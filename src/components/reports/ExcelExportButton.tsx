import { useState } from "react";
import { FileSpreadsheet, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button, type ButtonProps } from "@/components/ui/button";
import type { SheetSpec } from "@/lib/xlsx";

interface ExcelExportButtonProps {
  /** File name without .xlsx */
  fileName: string;
  /** The workbook's sheets, built when clicked */
  build: () => SheetSpec[] | Promise<SheetSpec[]>;
  disabled?: boolean;
  className?: string;
  variant?: ButtonProps["variant"];
}

/** "Export Excel": builds the sheets on click and saves an .xlsx (the writer loads on first use). */
export function ExcelExportButton({ fileName, build, disabled, className, variant = "outline" }: ExcelExportButtonProps) {
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    try {
      const [{ downloadWorkbook }, sheets] = await Promise.all([import("@/lib/xlsx"), build()]);
      if (sheets.length === 0) {
        toast.info("Nothing to export");
        return;
      }
      downloadWorkbook(fileName, sheets);
    } catch (error) {
      toast.error("Couldn't create the Excel file", { description: error instanceof Error ? error.message : String(error) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button type="button" variant={variant} onClick={run} disabled={disabled || busy} className={className}>
      {busy ? (
        <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
      ) : (
        <FileSpreadsheet className="mr-2 h-4 w-4" aria-hidden="true" />
      )}
      Export Excel
    </Button>
  );
}
