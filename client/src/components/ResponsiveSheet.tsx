import type { ReactNode } from "react";
import { Dialog, DialogActions, DialogContent, DialogTitle, type DialogProps } from "@mui/material";
import { useIsMobile } from "../useIsMobile.js";
import { BottomSheet } from "./BottomSheet.js";

interface ResponsiveSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  actions?: ReactNode;
  maxWidth?: DialogProps["maxWidth"];
}

export const ResponsiveSheet = ({ open, onClose, title, children, actions, maxWidth = "xs" }: ResponsiveSheetProps) => {
  const isMobile = useIsMobile();

  if (isMobile) {
    return (
      <BottomSheet open={open} onClose={onClose} title={title} actions={actions}>
        {children}
      </BottomSheet>
    );
  }

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth={maxWidth}>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>{children}</DialogContent>
      {actions && <DialogActions>{actions}</DialogActions>}
    </Dialog>
  );
};
