
'use client';

import React from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

interface BodyMeasurementChartEntry {
  loggedAt: string;
  chestCm: number | string | null;
  waistCm: number | string | null;
  armsCm: number | string | null;
  thighsCm: number | string | null;
  shouldersCm: number | string | null;
}

interface BodyMeasurementChartProps {
  data: BodyMeasurementChartEntry[];
}

const BodyMeasurementChart: React.FC<BodyMeasurementChartProps> = ({ data }) => {
  const chartData = data.map((log) => ({
    date: new Date(log.loggedAt).toLocaleDateString(),
    chest: Number(log.chestCm ?? 0),
    waist: Number(log.waistCm ?? 0),
    arms: Number(log.armsCm ?? 0),
    thighs: Number(log.thighsCm ?? 0),
    shoulders: Number(log.shouldersCm ?? 0),
  }));

  return (
    <ResponsiveContainer width="100%" height={300}>
      <LineChart data={chartData}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis dataKey="date" />
        <YAxis />
        <Tooltip />
        <Legend />
        <Line type="monotone" dataKey="chest" stroke="#8884d8" name="Chest (cm)" />
        <Line type="monotone" dataKey="waist" stroke="#82ca9d" name="Waist (cm)" />
        <Line type="monotone" dataKey="arms" stroke="#ffc658" name="Arms (cm)" />
        <Line type="monotone" dataKey="thighs" stroke="#ff8042" name="Thighs (cm)" />
        <Line type="monotone" dataKey="shoulders" stroke="#0088FE" name="Shoulders (cm)" />
      </LineChart>
    </ResponsiveContainer>
  );
};

export default BodyMeasurementChart;
