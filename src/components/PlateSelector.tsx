import {useEffect, useRef, useState} from 'react';
import {ChevronDownIcon} from './Icons';

interface PlateSelectorProps {
  id?: string;
  placas: string[];
  value: string;
  onChange: (value: string) => void;
}

export function PlateSelector({
  id = 'placa',
  placas,
  value,
  onChange,
}: PlateSelectorProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handleOutside = (event: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={[
          'flex h-[46px] w-full cursor-pointer items-center justify-between rounded-[8px] border bg-white pr-3.5 pl-3.5 text-left text-[16px] outline-none transition-[border-color,box-shadow] sm:h-[42px] sm:text-[14.5px]',
          open
            ? 'border-[#0a4fa8] shadow-[0_0_0_3px_rgba(10,79,168,0.15)]'
            : 'border-[#cfd8e6] focus:border-[#0a4fa8] focus:shadow-[0_0_0_3px_rgba(10,79,168,0.15)]',
        ].join(' ')}
      >
        <span
          className={[
            'truncate tabular-nums',
            value ? 'font-semibold text-[#14203a]' : 'text-[#14203a]',
          ].join(' ')}
        >
          {value || 'Selecione a placa'}
        </span>
        <ChevronDownIcon
          className={[
            'h-4 w-4 shrink-0 text-[#14203a] transition-transform duration-150',
            open ? 'rotate-180' : '',
          ].join(' ')}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Lista de placas dos veículos"
          className="absolute top-full right-0 left-0 z-30 mt-1 rounded-[10px] border border-[#cfd8e6] bg-white p-2 shadow-[0_12px_28px_rgba(20,40,90,0.18)]"
        >
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
            {placas.map((item) => {
              const isSelected = value === item;
              return (
                <button
                  key={item}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onChange(item);
                    setOpen(false);
                  }}
                  className={[
                    'flex min-h-[34px] sm:min-h-[36px] cursor-pointer items-center justify-center rounded-[6px] border px-1 text-[12px] sm:text-[13px] font-semibold tabular-nums whitespace-nowrap transition-colors',
                    isSelected
                      ? 'border-[#0a4fa8] bg-[#0a4fa8] text-white'
                      : 'border-[#e4eaf3] bg-[#f8faff] text-[#14203a] hover:border-[#0a4fa8] hover:bg-[#edf4ff]',
                  ].join(' ')}
                >
                  {item}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
