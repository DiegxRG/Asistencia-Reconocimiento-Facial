import { useEffect } from 'react';
import { X } from 'lucide-react';
export function Toast({ message, onClose }: { message: string; onClose: () => void }) {
  useEffect(() => {
    const timer = window.setTimeout(onClose, 6500);
    return () => window.clearTimeout(timer);
  }, [message, onClose]);
  return (
    <div className={`toast ${message.startsWith('Error') ? 'toast-error' : ''}`} role="status">
      <span>{message}</span>
      <button aria-label="Cerrar aviso" onClick={onClose}>
        <X size={17} />
      </button>
    </div>
  );
}
