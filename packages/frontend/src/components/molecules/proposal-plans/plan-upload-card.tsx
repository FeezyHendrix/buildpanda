import { useRef, useState, type DragEvent } from "react";
import { Upload } from "lucide-react";
import { Button } from "@/components/atoms/button";
import { ProgressBar } from "@/components/atoms/progress-bar";
import { Spinner } from "@/components/atoms/spinner";
import { cn } from "@/lib/utils";

export type UploadState = "uploading" | "done" | "error";

export interface UploadItem {
  id: string;
  name: string;
  percent: number;
  state: UploadState;
  error?: string;
}

interface Props {
  uploads: UploadItem[];
  onFiles: (files: FileList | null) => void;
  /** A short drop target for a list that already has drawings in it. */
  compact?: boolean;
  /** One line under the first-drawing prompt, for what is particular to this owner. */
  note?: string;
}

const ACCEPT = ".dwg,.pdf,.png,.jpg,.jpeg,.webp";

function UploadRow({ item }: { item: UploadItem }) {
  return (
    <li className="flex items-center gap-3 px-4 py-2.5">
      <div className="flex size-5 shrink-0 items-center justify-center">
        {item.state === "uploading" ? (
          <Spinner size="xs" />
        ) : item.state === "done" ? (
          <span className="size-2 rounded-full bg-success-500" aria-hidden="true" />
        ) : (
          <span className="size-2 rounded-full bg-red-500" aria-hidden="true" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-3">
          <p className="truncate text-sm text-gray-800">{item.name}</p>
          <span className={cn("shrink-0 text-xs tabular-nums", item.state === "error" ? "text-red-600" : "text-gray-500")}>
            {item.state === "uploading" ? `${item.percent}%` : item.state === "done" ? "Uploaded" : "Failed"}
          </span>
        </div>
        {item.state === "uploading" ? (
          <ProgressBar value={item.percent} max={100} size="sm" className="mt-1.5" />
        ) : item.state === "error" && item.error ? (
          <p className="mt-0.5 text-xs text-red-600">{item.error}</p>
        ) : null}
      </div>
    </li>
  );
}
UploadRow.displayName = "UploadRow";

const FORMATS = "PDF and DWG drawings can be measured. PNG, JPG and WEBP pictures are kept for reference.";

/**
 * Where drawings go in. With nothing uploaded it is the whole empty state: one
 * prompt, one button. Once drawings are listed it shrinks to a row above them.
 */
export function PlanUploadCard({ uploads, onFiles, compact = false, note }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const choose = () => inputRef.current?.click();
  const drag = (over: boolean) => (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(over);
  };

  return (
    <div className="flex flex-col gap-3">
      <div
        onDragOver={drag(true)}
        onDragLeave={drag(false)}
        onDrop={(event) => {
          drag(false)(event);
          onFiles(event.dataTransfer.files);
        }}
        className={cn(
          "border border-dashed transition-colors",
          dragging ? "border-primary-500 bg-primary-50" : "border-[#C8C8C8] bg-white",
          compact ? "flex items-center justify-between gap-3 py-2 pl-4 pr-2" : "flex flex-col items-center px-6 py-12 text-center",
        )}
      >
        {compact ? (
          <>
            <p className="flex min-w-0 items-center gap-2 text-caption-l text-grey-450">
              <Upload className="size-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{dragging ? "Drop to upload" : "Drop more drawings here"}</span>
            </p>
            <Button type="button" variant="secondary" size="sm" onClick={choose}>
              Add drawings
            </Button>
          </>
        ) : (
          <>
            <div className="flex size-9 items-center justify-center border border-line bg-white text-ink">
              <Upload className="size-4" aria-hidden="true" />
            </div>
            <h3 className="mt-4 text-body-s font-semibold text-grey-800 text-balance">
              {dragging ? "Drop to upload" : "Add your first drawing"}
            </h3>
            <p className="mt-1 max-w-md text-caption-l text-grey-450 text-pretty">
              Drag files here or choose them from your computer. {FORMATS}
            </p>
            <Button type="button" variant="primary" size="lg" className="mt-4" onClick={choose}>
              Choose files
            </Button>
            {note ? <p className="mt-3 max-w-md text-xs text-grey-450 text-pretty">{note}</p> : null}
          </>
        )}
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          multiple
          className="hidden"
          onChange={(event) => {
            onFiles(event.target.files);
            // let the same file be chosen again after a failed upload
            event.target.value = "";
          }}
        />
      </div>
      {uploads.length > 0 ? (
        <ul className="divide-y divide-line-hair border border-line bg-white">
          {uploads.map((item) => (
            <UploadRow key={item.id} item={item} />
          ))}
        </ul>
      ) : null}
    </div>
  );
}
PlanUploadCard.displayName = "PlanUploadCard";
