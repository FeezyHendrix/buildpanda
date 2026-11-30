import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { cn } from "@/lib/utils";
import uploaderIcon from "@/assets/icons/uploader-icon.svg";

interface FileUploadProps {
  label?: string;
  optional?: boolean;
  height?: number;
  accept?: string;
  hint?: string;
  multiple?: boolean;
  onChange?: (files: FileList | null) => void;
  className?: string;
  /** One short row with no illustration, for a list that already has files in it. */
  compact?: boolean;
}

function FileUpload({
  label,
  optional = false,
  height = 300,
  accept,
  hint = "PDF, JPG or PNG (max. 10MB)",
  multiple = false,
  onChange,
  className,
  compact = false,
}: FileUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    onChange?.(e.target.files);
  };

  const handleDragOver = (e: DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setIsDragging(false);
    onChange?.(e.dataTransfer.files);
  };

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {label && (
        <p className="text-sm font-medium text-gray-900">
          {label}
          {optional && (
            <span className="font-normal text-gray-400"> (Optional)</span>
          )}
        </p>
      )}

      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        style={{ height }}
        className={cn(
          "flex w-full items-center justify-center rounded-xl border border-dashed border-[#C8C8C8]",
          compact ? "flex-row gap-2 px-4" : "flex-col gap-3",
          "outline-none transition-colors",
          "focus-visible:ring-2 focus-visible:ring-gray-900/10",
          isDragging
            ? "border-[#004DE7] bg-blue-50"
            : "hover:border-gray-400 hover:bg-gray-50",
        )}
      >
        {compact ? null : (
        <img
          src={uploaderIcon}
          alt=""
          aria-hidden="true"
          className="size-[100px]"
        />
        )}

        <div className={cn("flex items-center", compact ? "flex-row flex-wrap justify-center gap-x-2" : "flex-col gap-1")}>
          <p className="text-sm text-gray-700">
            <span className="font-semibold text-[#004DE7]">
              Click to upload
            </span>{" "}
            or drag and drop
          </p>
          {hint && (
            <p className="text-xs text-gray-400">{hint}</p>
          )}
        </div>

        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          onChange={handleChange}
          className="hidden"
        />
      </button>
    </div>
  );
}

FileUpload.displayName = "FileUpload";

export { FileUpload, type FileUploadProps };
