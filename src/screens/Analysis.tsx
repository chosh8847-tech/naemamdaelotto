import { useApp, type Route } from '../app/context.ts';
import { HotList, PageTitle, PeriodSelect, Pic, Screen } from '../app/ui.tsx';
import { activeKeys, autoConditions, describe } from '../lib/conditions.ts';
import { DECADE_NAMES, writeReport } from '../lib/report.ts';
import { getStats } from '../lib/stats.ts';

function Bars({ rows }: { rows: [label: string, value: number][] }) {
  const max = Math.max(...rows.map((r) => r[1]), 1);
  return (
    <div className="bars">
      {rows.map(([label, value]) => (
        <div className="bar-row" key={label}>
          <span>{label}</span>
          <span>
            <span className="bar" style={{ width: `${(value / max) * 100}%` }} />
          </span>
          <b>{value}개</b>
        </div>
      ))}
    </div>
  );
}

export function Analysis({ route }: { route: Route }) {
  const { draws, conditions, change, toast } = useApp();
  const period = conditions.view.analysis;
  const s = getStats(draws, period);
  const report = writeReport(draws, period);
  const auto = autoConditions(draws);
  const on = activeKeys(auto);
  return (
    <Screen route={route} tab="analysis">
      <PageTitle
        pic="bars"
        side={<PeriodSelect label="분석 기간" value={period} onChange={(analysis) => change({ view: { ...conditions.view, analysis } })} />}
      >
        자동 패턴 분석
      </PageTitle>
      <section className="navy-card">
        <h2 className="with-pic">
          <Pic name="bulb" />
          {report.title}
        </h2>
        {report.lines.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </section>
      {s.hot.length > 0 && (
        <section className="card tone-pink">
          <h2 className="with-pic">
            <Pic name="fire" />
            자주 나온 번호
          </h2>
          <HotList list={s.hot} />
        </section>
      )}
      <section className="card tone-sky">
        <h2 className="with-pic">
          <Pic name="bars" />
          번호대별로 나온 개수
        </h2>
        <Bars rows={DECADE_NAMES.map((name, i) => [name, s.decades[i]])} />
      </section>
      <section className="card">
        <h2 className="with-pic">
          <Pic name="pair" />
          홀짝과 고저 개수
        </h2>
        <Bars rows={[['홀수', s.odd], ['짝수', s.even], ['1~22', s.low], ['23~45', s.high]]} />
      </section>
      <section className="card tone-green">
        <h2 className="with-pic">
          <Pic name="slider" />
          추천 조건
        </h2>
        <div className="tags">
          {(['hot', 'prev', 'odd', 'sum'] as const)
            .filter((k) => auto[k].on)
            .map((k) => (
              <span className="tag tone-white" key={k}>
                {describe(k, auto)}
              </span>
            ))}
        </div>
        <button
          className="button yellow"
          onClick={() => {
            // 골라 둔 제외수는 끄기만 하고 지우지 않는다. 보던 기간도 그대로 둔다.
            change({ ...auto, exclude: { ...conditions.exclude, on: false }, view: conditions.view });
            toast(`번호 ${on.number.length}개 + 패턴 ${on.pattern.length}개 조건을 넣었어요`);
          }}
        >
          이 조건 그대로 넣기
        </button>
      </section>
      <p className="note">지난 기록 정리예요. 당첨 확률은 모두 같아요.</p>
    </Screen>
  );
}
