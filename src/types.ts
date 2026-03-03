export type EventSource = 'manual' | 'voice';

export interface CourseEvent {
  id: string;
  title: string;
  dateKey: string;
  startTime: string;
  endTime: string;
  source: EventSource;
  rawText?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ParseResult {
  title?: string;
  dateKey?: string;
  startTime?: string;
  endTime?: string;
  confidence: number;
  errors: string[];
}
