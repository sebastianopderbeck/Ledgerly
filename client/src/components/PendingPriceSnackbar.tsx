import { Snackbar } from "@mui/material";
import { PENDING_SAVE_NOTICE } from "../instruments.js";

interface PendingPriceSnackbarProps {
  open: boolean;
  onClose: () => void;
}

const AUTO_HIDE_MS = 6000;

export const PendingPriceSnackbar = ({ open, onClose }: PendingPriceSnackbarProps) => (
  <Snackbar open={open} autoHideDuration={AUTO_HIDE_MS} onClose={onClose} message={PENDING_SAVE_NOTICE} />
);
