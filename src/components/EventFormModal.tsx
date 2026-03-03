import { useEffect, useRef, useState } from 'react';
import type { CourseEvent, EventSource } from '../types';
import { parseEventText } from '../lib/parser';
import { startAudioRecording, transcribeWithServer, type RecorderSession } from '../lib/voice';

interface Props {
  open: boolean;
  mode: 'create' | 'edit';
  initialDateKey: string;
  enableVoiceInput: boolean;
  event?: CourseEvent;
  onClose: () => void;
  onSave: (input: {
    title: string;
    dateKey: string;
    startTime: string;
    endTime: string;
    source: EventSource;
    rawText?: string;
    repeatWeeklyInMonth?: boolean;
  }) => void;
  onDelete?: () => void;
}

export default function EventFormModal({
  open,
  mode,
  initialDateKey,
  enableVoiceInput,
  event,
  onClose,
  onSave,
  onDelete,
}: Props) {
  const [title, setTitle] = useState(event?.title ?? '');
  const [dateKey, setDateKey] = useState(event?.dateKey ?? initialDateKey);
  const [startTime, setStartTime] = useState(event?.startTime ?? '10:00');
  const [endTime, setEndTime] = useState(event?.endTime ?? '12:00');
  const [source, setSource] = useState<EventSource>(event?.source ?? 'manual');
  const [rawText, setRawText] = useState(event?.rawText);
  const [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [repeatWeeklyInMonth, setRepeatWeeklyInMonth] = useState(false);
  const recorderRef = useRef<RecorderSession | null>(null);

  useEffect(() => {
    if (!open) {
      recorderRef.current?.cancel();
      recorderRef.current = null;
      setRecording(false);
      setVoiceBusy(false);
    }
    return () => {
      recorderRef.current?.cancel();
      recorderRef.current = null;
    };
  }, [open]);

  if (!open) return null;

  const submit = () => {
    if (!title.trim()) {
      setError('课程名称不能为空');
      return;
    }
    if (startTime >= endTime) {
      setError('结束时间必须晚于开始时间');
      return;
    }
    let shouldRepeat = repeatWeeklyInMonth;
    const weekPatternInVoice = rawText && /(?:下周)?周[一二三四五六日天]/.test(rawText);
    if (!shouldRepeat && mode === 'create' && source === 'voice' && weekPatternInVoice) {
      shouldRepeat = window.confirm('检测到“周X”表达，是否按本月每周同一时段自动添加？');
    }

    onSave({
      title: title.trim(),
      dateKey,
      startTime,
      endTime,
      source,
      rawText,
      repeatWeeklyInMonth: shouldRepeat,
    });
    onClose();
  };

  const applyVoiceText = (text: string) => {
    setRawText(text);
    const parsed = parseEventText(text, dateKey);
    if (parsed.title) setTitle(parsed.title);
    if (parsed.dateKey) setDateKey(parsed.dateKey);
    if (parsed.startTime) setStartTime(parsed.startTime);
    if (parsed.endTime) setEndTime(parsed.endTime);
    setSource('voice');
    if (parsed.errors.length > 0) {
      setError(`语音已录入，可手动修正：${parsed.errors.join('；')}`);
    }
  };

  const fillFromVoice = async () => {
    setError(null);
    try {
      if (!recording) {
        recorderRef.current = await startAudioRecording();
        setRecording(true);
        return;
      }

      const recorder = recorderRef.current;
      if (!recorder) {
        setRecording(false);
        throw new Error('录音会话异常，请重试。');
      }

      setVoiceBusy(true);
      const audioBlob = await recorder.stop();
      recorderRef.current = null;
      setRecording(false);
      const text = await transcribeWithServer(audioBlob);
      applyVoiceText(text);
    } catch (err) {
      setRecording(false);
      const message = err instanceof Error ? err.message : '语音识别失败，请改用手工录入。';
      setError(message);
    } finally {
      setVoiceBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>{mode === 'create' ? '新增课程' : '编辑课程'}</h2>
        <div className="form-row">
          <label htmlFor="title">课程名</label>
          <input
            id="title"
            data-testid="event-form-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="例如：IG math"
          />
        </div>
        <div className="form-row">
          <label htmlFor="dateKey">日期</label>
          <input
            id="dateKey"
            data-testid="event-form-date"
            type="date"
            value={dateKey}
            onChange={(e) => setDateKey(e.target.value)}
          />
        </div>
        <div className="form-row split">
          <div>
            <label htmlFor="startTime">开始</label>
            <input
              id="startTime"
              data-testid="event-form-start"
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="endTime">结束</label>
            <input
              id="endTime"
              data-testid="event-form-end"
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
            />
          </div>
        </div>
        {mode === 'create' ? (
          <div className="form-row">
            <label className="checkbox-row">
              <input
                data-testid="event-form-repeat-weekly"
                type="checkbox"
                checked={repeatWeeklyInMonth}
                onChange={(e) => setRepeatWeeklyInMonth(e.target.checked)}
              />
              按每周重复到本月结束
            </label>
          </div>
        ) : null}

        <div className="actions">
          {enableVoiceInput ? (
            <button type="button" onClick={fillFromVoice} disabled={voiceBusy}>
              {voiceBusy ? '识别中...' : recording ? '停止并识别' : '语音填入'}
            </button>
          ) : null}
          {mode === 'edit' && onDelete ? (
            <button type="button" data-testid="event-form-delete" className="danger" onClick={onDelete}>
              删除
            </button>
          ) : null}
          <button type="button" onClick={onClose}>取消</button>
          <button type="button" data-testid="event-form-save" onClick={submit}>保存</button>
        </div>

        {error ? <p className="error">{error}</p> : null}
        {rawText ? <p className="hint">语音原文：{rawText}</p> : null}
      </div>
    </div>
  );
}
