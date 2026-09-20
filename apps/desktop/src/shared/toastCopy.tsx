import { buttonVariants, cn } from '@bayon/design-system';
import { Copy } from 'lucide-react';
import { type ExternalToast, toast } from 'sonner';

export function toastCopyText(message: unknown, description?: unknown): string {
  const parts = [plain(message), plain(description)].filter(Boolean);
  return parts.join('\n');
}

function plain(node: unknown): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  return '';
}

type ToastMessage = Parameters<typeof toast.error>[0];
type ToastFn = (message: ToastMessage, data?: ExternalToast) => string | number;

function withCopy(fn: ToastFn): ToastFn {
  return (message, data) => {
    if (data?.action) return fn(message, data);
    const text = toastCopyText(message, data?.description);
    if (!text) return fn(message, data);
    return fn(message, {
      ...data,
      classNames: {
        ...data?.classNames,
        actionButton: cn(
          buttonVariants({ variant: 'ghost', size: 'icon-sm' }),
          '!bg-transparent !p-0 !leading-none !justify-center !shadow-none',
          data?.classNames?.actionButton,
        ),
      },
      actionButtonStyle: {
        ...data?.actionButtonStyle,
        background: 'transparent',
        color: 'inherit',
        padding: 0,
        height: 28,
        width: 28,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      },
      action: {
        label: (
          <span className="flex size-full items-center justify-center">
            <Copy className="size-3.5" aria-hidden />
            <span className="sr-only">Copy</span>
          </span>
        ),
        onClick: () => {
          void navigator.clipboard.writeText(text);
        },
      },
    });
  };
}

export function installToastCopy(): void {
  toast.error = withCopy(toast.error) as typeof toast.error;
  toast.warning = withCopy(toast.warning) as typeof toast.warning;
  toast.info = withCopy(toast.info) as typeof toast.info;
  toast.success = withCopy(toast.success) as typeof toast.success;
  toast.message = withCopy(toast.message) as typeof toast.message;
}
