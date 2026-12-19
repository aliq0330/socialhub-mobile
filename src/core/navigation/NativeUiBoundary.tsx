import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** What to render instead when a native component throws while rendering. */
  fallback: ReactNode;
  onError?: (error: Error) => void;
}

/** Catches a failing native iOS component (for example a native view the app binary does not contain) and shows the regular UI instead of crashing. */
export class NativeUiBoundary extends Component<Props, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: Error, _info: ErrorInfo): void {
    this.props.onError?.(error);
  }

  override render(): ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
