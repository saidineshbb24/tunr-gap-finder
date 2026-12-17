export interface ApiResponse<T> {
  success: boolean;
  message: string;
  timestamp: string;
  path: string;
  request_id: string;
  data: T;
  error_type?: string;
  details?: unknown;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public requestId?: string,
    public errorType?: string,
    public status?: number,
  ) {
    super(message);
  }
}
