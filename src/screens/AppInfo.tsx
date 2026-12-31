import { useApp, type Route } from '../app/context.ts';
import { isSample } from '../app/services.ts';
import { PageTitle, Screen } from '../app/ui.tsx';
import { DEFAULT_CONDITIONS } from '../lib/conditions.ts';
import { formatDate } from '../lib/data.ts';

export function AppInfo({ route }: { route: Route }) {
  const { latest, change, toast } = useApp();
  return (
    <Screen route={route} className="prose">
      <PageTitle pic="bulb" close>
        앱 정보
      </PageTitle>
      <section className="card tone-yellow">
        <h2>꼭 알아 두세요</h2>
        <p>
          <b>이 앱은 동행복권의 공식 앱이 아닙니다.</b>
        </p>
        <p>
          <b>재미로 보는 번호 추첨이며 당첨을 보장하지 않습니다.</b>
        </p>
        <p>이 앱에서는 복권을 살 수 없어요.</p>
      </section>
      <section className="card">
        <h2>당첨번호</h2>
        <p>
          {isSample
            ? '예시 데이터예요. 실제 당첨번호가 아니에요.'
            : `1회부터 ${latest.round}회(${formatDate(latest.date)})까지 들어 있어요. 동행복권에서 공개한 번호예요.`}
        </p>
      </section>
      <section className="card">
        <h2>조건 처음으로</h2>
        <p>저장한 번호는 지워지지 않아요.</p>
        <button
          className="button outline"
          onClick={() => {
            change(DEFAULT_CONDITIONS);
            toast('조건을 처음 상태로 되돌렸어요');
          }}
        >
          조건 되돌리기
        </button>
      </section>
      <section className="card">
        <h2>개인정보</h2>
        <p>이름이나 연락처를 묻지 않아요. 고른 조건과 저장한 번호는 이 폰에만 있어요.</p>
        <p>카메라와 사진은 QR코드를 읽는 데만 쓰고, 저장하거나 보내지 않아요.</p>
      </section>
      <section className="card">
        <h2>버전</h2>
        <p>내맘대로또 1.3.0</p>
        <p>글꼴: IBM Plex Sans KR (SIL Open Font License 1.1)</p>
        <p>QR 읽기: jsQR (Apache License 2.0)</p>
      </section>
    </Screen>
  );
}
