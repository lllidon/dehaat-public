import { useEffect, useId, useRef } from 'react';
import { BookOpen, X } from 'lucide-react';

export default function HelpDialog({
  open,
  onClose,
  title = 'راهنما',
  description = '',
  children,
}) {
  const titleId = useId();
  const descriptionId = useId();
  const onCloseRef = useRef(onClose);

  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

  useEffect(() => {
    if (!open) return undefined;
    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = event => {
      if (event.key === 'Escape') onCloseRef.current?.();
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="help-dialog-backdrop"
      role="presentation"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <section
        className="help-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        dir="rtl"
      >
        <header className="help-dialog-header">
          <span className="help-dialog-icon"><BookOpen size={21}/></span>
          <div className="help-dialog-heading">
            <h2 id={titleId}>{title}</h2>
            {description && <p id={descriptionId}>{description}</p>}
          </div>
          <button type="button" className="help-dialog-close" onClick={onClose} aria-label="بستن راهنما">
            <X size={19}/>
          </button>
        </header>
        <div className="help-dialog-content">{children}</div>
        <footer className="help-dialog-footer">
          <button type="button" className="primary" onClick={onClose}>متوجه شدم</button>
        </footer>
      </section>
    </div>
  );
}
