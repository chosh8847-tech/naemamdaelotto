import { Capacitor } from '@capacitor/core';
import jsQR from 'jsqr';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp, type Route } from '../app/context.ts';
import { Icon, Pic, Screen } from '../app/ui.tsx';
import { parseQr } from '../lib/ticket.ts';

type Camera = 'starting' | 'on' | 'denied' | 'none';

const MESSAGES = {
  'not-lotto': '로또 용지의 QR코드가 아니에요',
  unreadable: '읽지 못했어요. 직접 입력해 주세요',
  'no-code': '사진에서 QR코드를 못 찾았어요',
  'bad-file': '열 수 없는 사진이에요',
};

function readCode(source: CanvasImageSource, width: number, height: number, longSide: number): string | null {
  const scale = Math.min(1, longSide / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(source, 0, 0, w, h);
  return jsQR(ctx.getImageData(0, 0, w, h).data, w, h)?.data ?? null;
}

const hasTorch = (t: MediaStreamTrack) => !!(t.getCapabilities?.() as { torch?: boolean } | undefined)?.torch;
const stop = (s: MediaStream) => s.getTracks().forEach((t) => t.stop());

/** 앞서 찾은 주 카메라. 다음에는 바로 이것을 연다. */
let mainCamera = '';

/**
 * 뒤쪽 카메라를 연다. 렌즈가 여러 개인 폰은 초점을 못 맞추는 보조 카메라를 먼저 줄 때가 있다.
 * 손전등은 주 카메라에 붙어 있으므로, 손전등이 있는 뒤쪽 카메라를 찾아 바꾼다.
 */
async function openCamera(cancelled: () => boolean): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'NotFoundError');
  const open = (camera: MediaTrackConstraints) =>
    navigator.mediaDevices.getUserMedia({ video: { ...camera, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
  const byId = (id: string) => open({ deviceId: { exact: id } });
  if (mainCamera) {
    try {
      return await byId(mainCamera);
    } catch {
      mainCamera = '';
    }
  }
  const first = await open({ facingMode: 'environment' });
  const track = first.getVideoTracks()[0];
  const firstId = track.getSettings().deviceId;
  if (hasTorch(track)) return first;
  const others = (await navigator.mediaDevices.enumerateDevices())
    .filter((d) => d.kind === 'videoinput' && d.deviceId !== firstId && /back/i.test(d.label))
    .sort((a, b) => a.label.localeCompare(b.label))
    .slice(0, 3);
  if (others.length === 0 || !firstId) return first;
  // 카메라는 한 번에 하나만 열 수 있는 폰이 많다
  stop(first);
  for (const d of others) {
    if (cancelled()) break;
    try {
      const s = await byId(d.deviceId);
      if (hasTorch(s.getVideoTracks()[0])) {
        mainCamera = d.deviceId;
        return s;
      }
      stop(s);
    } catch {
      // 열 수 없는 카메라는 건너뛴다
    }
  }
  return byId(firstId);
}

export function QrScan({ route }: { route: Route }) {
  const { push, replace, back, toast } = useApp();
  const [camera, setCamera] = useState<Camera>('starting');
  const [tryNo, setTryNo] = useState(0);
  const [message, setMessage] = useState('');
  /** 손전등을 못 쓰는 폰이면 null */
  const [torch, setTorch] = useState<boolean | null>(null);
  const track = useRef<MediaStreamTrack | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const status = useRef<HTMLDivElement>(null);

  // 글자를 크게 쓰면 안내가 화면 아래로 밀리므로 보이는 곳으로 올린다
  useEffect(() => {
    if (message) status.current?.scrollIntoView({ block: 'nearest' });
  }, [message]);

  /** 용지를 읽었으면 결과 화면으로 가고 true를 돌려준다 */
  const handle = useCallback(
    (text: string): boolean => {
      const r = parseQr(text);
      if (!r.ok) {
        setMessage(MESSAGES[r.reason]);
        return false;
      }
      // 뒤로 갔을 때 카메라가 같은 용지를 또 읽지 않도록 이 화면을 결과로 바꾼다
      replace({ name: 'check', ticket: r.ticket });
      return true;
    },
    [replace],
  );
  const handleRef = useRef(handle);
  useEffect(() => {
    handleRef.current = handle;
  });

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer = 0;
    let torchTimer = 0;
    let stopped = false;
    const el = video.current!;

    const scan = () => {
      if (stopped) return;
      if (el.readyState >= el.HAVE_CURRENT_DATA && el.videoWidth > 0) {
        const text = readCode(el, el.videoWidth, el.videoHeight, 800);
        if (text && handleRef.current(text)) return;
      }
      timer = window.setTimeout(scan, 180);
    };

    const start = async () => {
      setCamera('starting');
      try {
        const s = await openCamera(() => stopped);
        if (stopped) return stop(s);
        stream = s;
        el.srcObject = s;
        await el.play();
        setCamera('on');
        const t = s.getVideoTracks()[0];
        track.current = t;
        // 카메라가 막 켜졌을 때는 손전등이 있는지 아직 모르는 폰이 있어 잠시 뒤 한 번 더 본다
        const findTorch = () => {
          if (hasTorch(t)) setTorch((v) => v ?? false);
        };
        findTorch();
        torchTimer = window.setTimeout(findTorch, 800);
        scan();
      } catch (e) {
        // 폰에서는 권한을 거절해도 '카메라 없음'으로 알려 오는 일이 있어서, 다시 켤 수 있게 안내한다
        if (!stopped) setCamera(Capacitor.isNativePlatform() || (e as DOMException).name === 'NotAllowedError' ? 'denied' : 'none');
      }
    };
    void start();
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearTimeout(torchTimer);
      track.current = null;
      setTorch(null);
      if (stream) stop(stream);
    };
  }, [tryNo]);

  const switchTorch = async () => {
    const on = !torch;
    try {
      await track.current!.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] });
      setTorch(on);
    } catch {
      setTorch(null);
      toast('이 폰에서는 손전등을 켤 수 없어요');
    }
  };

  const readPhoto = async (photo: File) => {
    setMessage('');
    let image: ImageBitmap;
    try {
      image = await createImageBitmap(photo);
    } catch {
      setMessage(MESSAGES['bad-file']);
      return;
    }
    // 사진 크기에 따라 잘 읽히는 배율이 달라서 몇 가지로 시도한다
    let text: string | null = null;
    for (const side of [1200, 700, 2200]) {
      text = readCode(image, image.width, image.height, side);
      if (text !== null) break;
    }
    image.close();
    if (text === null) setMessage(MESSAGES['no-code']);
    else handle(text);
  };

  return (
    <Screen
      route={route}
      dark
      className="qr"
      footer={
        <div className="qr-buttons">
          <button className="tone-sky" onClick={() => file.current?.click()}>
            <Pic name="photo" />
            사진 열기
          </button>
          <button className="tone-pink" onClick={() => push({ name: 'manual' })}>
            <Pic name="pen" />
            직접 입력
          </button>
          {torch !== null && (
            <button className="tone-yellow" aria-pressed={torch} onClick={() => void switchTorch()}>
              <Pic name="torch" />
              {torch ? '손전등 끄기' : '손전등'}
            </button>
          )}
          <input
            ref={file}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const photo = e.target.files?.[0];
              e.target.value = '';
              if (photo) void readPhoto(photo);
            }}
          />
        </div>
      }
    >
      <header className="qr-head">
        <Pic name="qr" />
        <h1>QR 당첨확인</h1>
        <button className="icon-button" aria-label="닫기" onClick={back}>
          <Icon name="close" />
        </button>
      </header>
      <p className="qr-guide">용지의 QR코드를 네모 안에 맞춰 주세요</p>
      <div className="qr-box">
        <svg className="qr-edge" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="M2 22V9a7 7 0 0 1 7-7h13M78 2h13a7 7 0 0 1 7 7v13M98 78v13a7 7 0 0 1-7 7H78M22 98H9a7 7 0 0 1-7-7V78" />
        </svg>
        <video ref={video} playsInline muted className={camera === 'on' ? '' : 'hidden'} />
        {camera === 'starting' && <p>카메라를 켜고 있어요</p>}
        {camera === 'denied' && (
          <div>
            <p>
              {tryNo === 0
                ? '카메라가 꺼져 있어요'
                : '폰 설정에서 카메라를 허용해 주세요'}
            </p>
            <button className="button outline" onClick={() => setTryNo((n) => n + 1)}>
              카메라 다시 켜기
            </button>
          </div>
        )}
        {camera === 'none' && <p>카메라를 찾지 못했어요</p>}
      </div>
      <div ref={status} className={`qr-tip ${message ? 'qr-message' : ''}`}>
        <Pic name="bulb" />
        <p role="status">{message || '용지를 평평하게 펴면 더 잘 읽혀요'}</p>
      </div>
    </Screen>
  );
}
