'use client';

import { PieChart, Pie, Cell, ResponsiveContainer, Legend } from 'recharts';

interface SpendingData {
  name: string;
  value: number;
  percentage: number;
  color: string;
  [key: string]: string | number; // Required for Recharts compatibility
}

interface SpendingPieChartProps {
  data: SpendingData[];
}

export function SpendingPieChart({ data }: SpendingPieChartProps) {
  return (
    <div className="w-full h-[300px] md:h-80">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            cx="50%"
            cy="50%"
            innerRadius="50%"
            outerRadius="78%"
            paddingAngle={2}
            // Slice gaps match the card, not a fixed white edge in dark mode
            stroke="var(--card)"
            dataKey="value"
          >
            {data.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={entry.color} />
            ))}
          </Pie>
          <Legend
            verticalAlign="bottom"
            wrapperStyle={{ paddingTop: 8, lineHeight: '20px' }}
            formatter={(value: string | number) => {
              // Find the data entry that matches this legend item
              const dataEntry = data.find((item) => item.name === value);
              return (
                <span className="text-xs sm:text-sm text-muted-foreground">
                  {value}{' '}
                  {dataEntry?.percentage !== undefined
                    ? `${dataEntry.percentage}%`
                    : ''}
                </span>
              );
            }}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
