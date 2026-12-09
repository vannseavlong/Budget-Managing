import { cloneElement, type ReactElement } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import {
  PlanVsActualCard,
  PlanVsActualTooltip,
  describePlanVsActual,
} from '../../components/charts/PlanVsActualChart';
import { buildPlanVsActualSeries } from '../../lib/plan-chart';

// jsdom has no layout, so give the chart a fixed size to draw into.
jest.mock('recharts', () => {
  const actual = jest.requireActual('recharts');
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: ReactElement }) => (
      <div style={{ width: 800, height: 320 }}>
        {cloneElement(
          children as ReactElement<object>,
          {
            width: 800,
            height: 320,
          } as object
        )}
      </div>
    ),
  };
});

const NOW = new Date(2026, 11, 8, 12);
const withPlan = buildPlanVsActualSeries(
  2026,
  11,
  [{ period: 'month', start_date: '2026-12-01', amount: 310 }],
  [{ date: '2026-12-02', amount: 50 }],
  NOW
);
const noPlan = buildPlanVsActualSeries(2026, 11, [], [], NOW);

const renderCard = (props: Partial<Parameters<typeof PlanVsActualCard>[0]>) =>
  render(
    <PlanVsActualCard
      series={withPlan}
      monthLabel="December 2026"
      onRetry={jest.fn()}
      {...props}
    />
  );

describe('PlanVsActualCard', () => {
  it('links the card header to the planner', () => {
    renderCard({});
    expect(screen.getByText('Plan vs Actual')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open planner' })).toHaveAttribute(
      'href',
      '/planner'
    );
  });

  it('draws the planned and spent lines with a legend and a today marker', () => {
    const { container } = renderCard({});
    expect(container.querySelectorAll('.recharts-line')).toHaveLength(2);
    expect(screen.getByText('Planned')).toBeInTheDocument();
    expect(screen.getByText('Spent')).toBeInTheDocument();
    expect(screen.getByText('Today')).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Set a plan in Planner' })
    ).not.toBeInTheDocument();
  });

  it('marks only the latest day on the spent line, even on the 1st', () => {
    const firstDay = buildPlanVsActualSeries(
      2026,
      11,
      [{ period: 'month', start_date: '2026-12-01', amount: 310 }],
      [{ date: '2026-12-01', amount: 12 }],
      new Date(2026, 11, 1, 9)
    );
    const { container } = renderCard({ series: firstDay });
    expect(
      container.querySelectorAll('.recharts-line-dots circle')
    ).toHaveLength(1);
  });

  it('has no today marker for a past month', () => {
    renderCard({
      series: buildPlanVsActualSeries(
        2026,
        10,
        [{ period: 'month', start_date: '2026-11-01', amount: 300 }],
        [],
        NOW
      ),
    });
    expect(screen.queryByText('Today')).not.toBeInTheDocument();
  });

  it('asks for a plan when the month has none', () => {
    const { container } = renderCard({ series: noPlan });
    expect(
      screen.getByText('No spending plan for December 2026.')
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Set a plan in Planner' })
    ).toHaveAttribute('href', '/planner');
    expect(container.querySelector('.recharts-line')).toBeNull();
  });

  it('shows a load error with a retry inside the card', async () => {
    const onRetry = jest.fn();
    renderCard({ error: 'Plans are unavailable', onRetry });
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Plans are unavailable'
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    });
    expect(onRetry).toHaveBeenCalled();
    // The header link stays usable
    expect(screen.getByRole('link', { name: 'Open planner' })).toBeVisible();
  });
});

describe('text alternative', () => {
  it('labels the chart with a summary through today', () => {
    renderCard({});
    // Month to date: Dec 1-8 planned 10 a day, 50 spent on Dec 2; then Dec 8 alone
    expect(
      screen.getByRole('img', {
        name: 'Plan vs actual spending. Through Dec 8: planned $80, spent $50, $30 under plan. Dec 8: planned $10, spent $0. Month plan $310.',
      })
    ).toBeInTheDocument();
  });

  it('summarises a past month through its last day', () => {
    const series = buildPlanVsActualSeries(
      2026,
      10,
      [{ period: 'month', start_date: '2026-11-01', amount: 300 }],
      [{ date: '2026-11-03', amount: 312.5 }],
      NOW
    );
    expect(describePlanVsActual(series)).toBe(
      'Through Nov 30: planned $300, spent $312.5, $12.5 over plan. Month plan $300.'
    );
  });

  it('states only the plan for a future month', () => {
    const series = buildPlanVsActualSeries(
      2027,
      0,
      [{ period: 'month', start_date: '2027-01-01', amount: 310 }],
      [],
      NOW
    );
    expect(describePlanVsActual(series)).toBe(
      'Month plan $310. No spending yet.'
    );
  });
});

describe('PlanVsActualTooltip', () => {
  const tooltip = (planned: number, actual: number | null) =>
    render(
      <PlanVsActualTooltip
        active
        payload={[{ payload: { date: '2026-12-08', planned, actual } }]}
      />
    );

  it('shows both values and how far over the plan spending is', () => {
    tooltip(10, 22.5);
    expect(screen.getByText('Dec 8')).toBeInTheDocument();
    expect(screen.getByText('Planned: $10')).toBeInTheDocument();
    expect(screen.getByText('Spent: $22.5')).toBeInTheDocument();
    expect(screen.getByText('$12.5 over plan')).toBeInTheDocument();
  });

  it('says how far under the plan spending is', () => {
    tooltip(10, 4);
    expect(screen.getByText('$6 under plan')).toBeInTheDocument();
  });

  it('shows only the plan for days after today', () => {
    tooltip(10, null);
    expect(screen.getByText('Planned: $10')).toBeInTheDocument();
    expect(screen.queryByText(/Spent/)).not.toBeInTheDocument();
    expect(screen.queryByText(/plan$/)).not.toBeInTheDocument();
  });
});
