import type { ReactNode } from "react";
import { Card, CardContent, Typography } from "@mui/material";
import { MotionBox } from "../motion/motion.js";
import { fadeUpItem } from "../motion/variants.js";
import { compactCardContentSx } from "../compactCardContentSx.js";
import { chartCardSx } from "./chartCardSx.js";

interface ChartCardProps {
  title: string;
  children: ReactNode;
}

export const ChartCard = ({ title, children }: ChartCardProps) => (
  <MotionBox variants={fadeUpItem}>
    <Card sx={chartCardSx}><CardContent sx={compactCardContentSx}>
      <Typography variant="h6" sx={{ mb: 1 }}>{title}</Typography>
      {children}
    </CardContent></Card>
  </MotionBox>
);
