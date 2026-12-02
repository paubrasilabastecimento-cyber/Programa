import {useEffect, useRef, useState, type ChangeEvent, type DragEvent, type KeyboardEvent, type ReactNode} from 'react';
import {CameraPlaceholderIcon} from './Icons';

interface PhotoDropzoneProps {
  id: string;
  label: string;
  points?: number;
  icon: ReactNode;
  file: File | null;
  error?: string;
  onChange: (file: File | null) => void;
  onInvalidFile?: (message: string) => void;
}

export function PhotoDropzone({
  id,
  label,
  points,
  icon,
  file,
  error,
  onChange,
  onInvalidFile,
}: PhotoDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      if (inputRef.current) {
        inputRef.current.value = '';
      }
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  const handleSelectedFile = (selected: File | undefined) => {
    if (!selected) return;
    if (!selected.type.startsWith('image/')) {
      onInvalidFile?.('Envie apenas arquivos de imagem.');
      return;
    }
    onChange(selected);
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    handleSelectedFile(e.target.files?.[0]);
  };

  const handleRemove = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (inputRef.current) {
      inputRef.current.value = '';
    }
    onChange(null);
  };

  const handleDragEnter = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setIsDragging(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    handleSelectedFile(e.dataTransfer.files?.[0]);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      inputRef.current?.click();
    }
  };

  const hasFile = Boolean(previewUrl);

  return (
    <div>
      <label
        htmlFor={id}
        className="mb-2 flex items-center gap-2 text-[14px] font-bold text-[#14203a]"
      >
        <span className="h-[26px] w-[26px] shrink-0">{icon}</span>
        <span>
          {label}
          {points !== undefined && (
            <span className="font-semibold text-[#0b3d7a] tabular-nums">
              {' '}
              · {points} pts
            </span>
          )}{' '}
          <span className="text-[#e0262d]">*</span>
        </span>
      </label>

      <div
        role="button"
        tabIndex={0}
        aria-label={label}
        onClick={() => inputRef.current?.click()}
        onKeyDown={handleKeyDown}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={[
          'relative flex h-[156px] sm:h-[170px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-[10px] border-2 bg-white text-center transition-colors duration-200 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#0a4fa8]/25',
          hasFile
            ? 'border-solid border-[#2e9e5b]'
            : isDragging
              ? 'border-dashed border-[#0a4fa8] bg-[#f5f9ff]'
              : 'border-dashed border-[#c9d2e0] hover:border-[#0a4fa8] hover:bg-[#f5f9ff]',
        ].join(' ')}
      >
        {previewUrl ? (
          <>
            <img
              src={previewUrl}
              alt={`Pré-visualização: ${label}`}
              className="absolute inset-0 h-full w-full object-cover"
            />
            <button
              type="button"
              onClick={handleRemove}
              title="Remover"
              aria-label={`Remover ${label}`}
              className="absolute top-2 right-2 z-10 flex h-10 w-10 sm:h-8 sm:w-8 cursor-pointer items-center justify-center rounded-full border-0 bg-black/70 text-xl sm:text-base leading-none text-white transition-colors hover:bg-black/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              ×
            </button>
          </>
        ) : (
          <>
            <CameraPlaceholderIcon className="mb-2.5 h-10 w-10 sm:mb-3.5 sm:h-11 sm:w-11" />
            <div className="px-3 text-[13.5px] font-medium text-[#2a3a55] sm:font-normal">
              <span className="sm:hidden">Toque para tirar ou escolher foto</span>
              <span className="hidden sm:inline">Clique para adicionar uma foto</span>
            </div>
            <div className="mt-[3px] px-3 text-[11.5px] text-[#6b7a90] tabular-nums">
              <span className="sm:hidden">
                Câmera ou galeria do celular
                {points !== undefined ? ` · Vale ${points} pontos` : ''}
              </span>
              <span className="hidden sm:inline">
                ou arraste o arquivo aqui
                {points !== undefined ? ` · Vale ${points} pontos` : ''}
              </span>
            </div>
          </>
        )}

        <input
          ref={inputRef}
          id={id}
          type="file"
          accept="image/*"
          onChange={handleInputChange}
          className="hidden"
        />
      </div>

      <div className="mt-1.5 min-h-[16px] text-[12.5px] text-[#e0262d]" role="alert">
        {error ?? ''}
      </div>
    </div>
  );
}
