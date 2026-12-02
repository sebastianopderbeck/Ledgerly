import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { Box, Button, Typography } from "@mui/material";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import { checkImportSelection, IMPORT_PICKER_TYPES } from "../importSelection.js";
import { useIsMobile } from "../useIsMobile.js";

interface FileDropzoneProps { onFiles: (files: File[]) => void; disabled?: boolean; }

export const FileDropzone = ({ onFiles, disabled = false }: FileDropzoneProps) => {
  const isMobile = useIsMobile();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFiles = (files: File[]) => {
    if (files.length === 0) return;
    const problem = checkImportSelection(files);
    setError(problem);
    if (!problem) onFiles(files);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    handleFiles(Array.from(e.dataTransfer.files));
  };

  const handlePick = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = "";
    handleFiles(picked);
  };

  const errorText = error ? <Typography color="error" variant="body2" sx={{ mt: 2 }}>{error}</Typography> : null;

  return (
    <Box
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      sx={{
        border: "2px dashed", borderColor: dragging ? "primary.main" : "divider",
        borderRadius: 2, p: { xs: 3, md: 5 }, textAlign: "center", mb: 3,
        opacity: disabled ? 0.6 : 1,
      }}
    >
      <UploadFileIcon fontSize="large" color="action" />
      {!isMobile && <Typography sx={{ my: 1 }}>Arrastrá el PDF, la captura del crédito o el export del exchange</Typography>}
      <Button
        variant="contained"
        disabled={disabled}
        fullWidth={isMobile}
        onClick={() => inputRef.current?.click()}
        sx={{ mt: { xs: 1, md: 0 } }}
      >
        Elegir archivo
      </Button>
      {errorText}
      <input
        ref={inputRef}
        type="file"
        accept={IMPORT_PICKER_TYPES.join(",")}
        multiple
        hidden
        onChange={handlePick}
      />
    </Box>
  );
};
