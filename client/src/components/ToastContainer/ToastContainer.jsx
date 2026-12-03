import React from 'react';
import './ToastContainer.css';

const ToastContainer = ({ toasts, onDismiss }) => {
  if (!toasts || toasts.length === 0) return null;

  return (
    <div className="eco-toast-container" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`eco-toast eco-toast--${toast.type || 'info'}`}>
          <div className="eco-toast__icon">
            <i
              className={`fas ${
                toast.type === 'success'
                  ? 'fa-check-circle'
                  : toast.type === 'error'
                  ? 'fa-exclamation-circle'
                  : toast.type === 'warning'
                  ? 'fa-bell'
                  : 'fa-info-circle'
              }`}
            />
          </div>
          <div className="eco-toast__body">
            {toast.title && <div className="eco-toast__title">{toast.title}</div>}
            <div className="eco-toast__msg">{toast.message}</div>
          </div>
          <button
            type="button"
            className="eco-toast__close"
            onClick={() => onDismiss(toast.id)}
            aria-label="Dismiss notification"
          >
            <i className="fas fa-times" />
          </button>
        </div>
      ))}
    </div>
  );
};

export default ToastContainer;
