
'use client';

import React from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

interface WeightChartEntry {
  loggedAt: string;
  weightKg: number | string | null;
}

interface WeightChartProps {
  data: WeightChartEntry[];
}

const WeightChart: React.FC<WeightChartProps> = ({ data }) => {
  const chartData = data.map((log) => ({
    date: new Date(log.loggedAt).toLocaleDateString(),
    weight: Number(log.weightKg ?? 0),
  }));

  return (
    <ResponsiveContainer width="100%" height={300}>
      <LineChart data={chartData}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis dataKey="date" />
        <YAxis />
        <Tooltip />
        <Legend />
        <Line type="monotone" dataKey="weight" stroke="#8884d8" activeDot={{ r: 8 }} />
      </LineChart>
    </ResponsiveContainer>
  );
};

export default WeightChart;
