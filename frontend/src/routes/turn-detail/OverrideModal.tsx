import { DatePicker, Form, Input, Modal } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { useEffect } from "react";
import type { TurnStep } from "@/types/turn.type";
import { formatDayTime } from "@/utils/format";
import { weekdayOf } from "./model";

interface Values {
  date: Dayjs;
  reason: string;
}

interface Props {
  step: TurnStep | null;
  asOf: string;
  onCancel: () => void;
  onSave: (plannedFinish: string, reason: string) => void;
}

/** Times keep the property's offset (TRD 10). Read it from the data date, e.g. "-07:00". */
export function offsetOf(asOf: string): string {
  const m = /([+-]\d{2}:\d{2}|Z)$/.exec(asOf);
  return m ? m[1] : "Z";
}

/** Parse the wall clock of an offset timestamp, so the picker shows the property's local time. */
function wallClock(value: string | null | undefined): Dayjs | undefined {
  if (!value) return undefined;
  const m = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})/.exec(value);
  const d = dayjs(m ? m[1] : value);
  return d.isValid() ? d : undefined;
}

/** Override form: date and reason, both required (TRD 11.4). The server rejects a date before the data date. */
export function OverrideModal({ step, asOf, onCancel, onSave }: Props) {
  const [form] = Form.useForm<Values>();
  const reason = Form.useWatch("reason", form);
  const date = Form.useWatch("date", form);
  const canSave = !!date && !!reason?.trim();

  useEffect(() => {
    if (!step) return;
    form.setFieldsValue({
      date: wallClock(step.override_planned_finish ?? step.predicted_finish ?? step.planned_finish),
      reason: step.override_reason ?? "",
    });
  }, [step, form]);

  const submit = async () => {
    const v = await form.validateFields();
    onSave(`${v.date.format("YYYY-MM-DDTHH:mm")}:00${offsetOf(asOf)}`, v.reason.trim());
  };

  return (
    <Modal
      open={step != null}
      title={step ? `Set a plan date for ${step.step}` : ""}
      okText="Save plan date"
      onOk={submit}
      okButtonProps={{ disabled: !canSave }}
      onCancel={onCancel}
      destroyOnHidden
      width={460}
    >
      {step && (
        <div className="flex flex-col gap-4 pt-2">
          <p className="text-[13px] text-muted">
            The manager&apos;s plan is shown beside the original plan. It does not change the slip or the status. Planned finish{" "}
            <span className="font-semibold text-ink-2">{formatDayTime(step.planned_finish)}</span>
            {step.predicted_finish && (
              <>
                , predicted <span className="font-semibold italic text-ink-2">{formatDayTime(step.predicted_finish)}</span>
              </>
            )}
            .
          </p>
          <Form form={form} layout="vertical" requiredMark>
            <Form.Item<Values>
              name="date"
              label="Manager's plan finish"
              extra={`On or after the data date, ${weekdayOf(asOf)}.`}
              rules={[{ required: true, message: "Pick a date and time" }]}
            >
              <DatePicker showTime={{ format: "HH:mm", minuteStep: 15 }} format="ddd D MMM YYYY HH:mm" className="w-full" />
            </Form.Item>
            <Form.Item<Values>
              name="reason"
              label="Reason"
              rules={[
                { required: true, message: "Give a reason for the override" },
                { whitespace: true, message: "Give a reason for the override" },
              ]}
            >
              <Input.TextArea rows={3} maxLength={300} showCount placeholder="For example: vendor confirmed a new date" />
            </Form.Item>
          </Form>
        </div>
      )}
    </Modal>
  );
}
