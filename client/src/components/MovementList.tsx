import { Box, Divider, IconButton, List, ListItem, ListItemText, Typography } from "@mui/material";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import type { MovementRow } from "../investmentForms.js";
import { DETAIL_TEXT_PROPS, LIST_SECTION_SX } from "./listSection.js";
import { iconTapTargetSx } from "./tapTarget.js";

interface MovementListProps {
  rows: MovementRow[];
  deleting?: boolean;
  onCorrect?: (movementId: string) => void;
  onDelete: (movementId: string) => void;
}

const CORRECTABLE_ROW_SX = { pr: 11 };

export const MovementList = ({ rows, deleting = false, onCorrect, onDelete }: MovementListProps) => {
  const rowSx = onCorrect ? CORRECTABLE_ROW_SX : undefined;
  const items = rows.map(({ id, label, detalle, correctLabel, deleteLabel }) => {
    const correctButton = onCorrect && (
      <IconButton aria-label={correctLabel} onClick={() => onCorrect(id)} sx={iconTapTargetSx}>
        <EditOutlinedIcon />
      </IconButton>
    );
    return (
      <ListItem
        key={id}
        disableGutters
        sx={rowSx}
        secondaryAction={(
          <>
            {correctButton}
            <IconButton aria-label={deleteLabel} disabled={deleting} onClick={() => onDelete(id)} sx={iconTapTargetSx}>
              <DeleteOutlineIcon />
            </IconButton>
          </>
        )}
      >
        <ListItemText primary={label} secondary={detalle} slotProps={{ secondary: DETAIL_TEXT_PROPS }} />
      </ListItem>
    );
  });

  return (
    <Box sx={LIST_SECTION_SX}>
      <Divider />
      <Typography variant="subtitle2">Aportes y retiros</Typography>
      <List dense disablePadding aria-label="aportes y retiros">{items}</List>
    </Box>
  );
};
