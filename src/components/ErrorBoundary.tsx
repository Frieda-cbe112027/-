import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || '應用程式發生預期外的錯誤',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FBF8F3] text-[#241B15] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[#FFFEFA] border border-[#E5DCCF] rounded-2xl p-8">
            <h2 className="text-xl font-semibold mb-2">畫面暫時無法顯示</h2>
            <p className="text-sm text-[#6B584C] mb-6 leading-relaxed">
              請重新整理頁面，或檢查網路連線與登入狀態後再試一次。
            </p>
            <div className="bg-[#F3EDE3] rounded-xl p-3 text-xs font-mono text-[#6B584C] break-all mb-6">
              {this.state.message}
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-[#C45A20] text-white text-sm font-medium hover:bg-[#A84916] transition-colors cursor-pointer"
            >
              重新載入
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
