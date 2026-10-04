/**
 * Client-side validation helpers for Test Management and Builder.
 * Aligns strictly with backend constraints defined in app/schemas/test.py.
 */

export interface ValidationResult {
  isValid: boolean;
  errors: Record<string, string>;
}

export function validateTestBasicInfo(data: {
  title: string;
  subject: string;
  durationMinutes?: number | string;
  description?: string | null;
  instructions?: string | null;
}): ValidationResult {
  const errors: Record<string, string> = {};

  const title = (data.title || "").trim();
  if (!title) {
    errors.title = "Assessment title is required.";
  } else if (title.length < 3) {
    errors.title = "Title must be at least 3 characters.";
  } else if (title.length > 255) {
    errors.title = "Title cannot exceed 255 characters.";
  }

  const subject = (data.subject || "").trim();
  if (!subject) {
    errors.subject = "Subject is required.";
  } else if (subject.length < 2) {
    errors.subject = "Subject must be at least 2 characters.";
  } else if (subject.length > 100) {
    errors.subject = "Subject cannot exceed 100 characters.";
  }

  if (data.durationMinutes !== undefined) {
    const dur =
      typeof data.durationMinutes === "number"
        ? data.durationMinutes
        : parseInt(data.durationMinutes, 10);
    if (isNaN(dur) || dur < 1) {
      errors.durationMinutes = "Duration must be at least 1 minute.";
    } else if (dur > 1440) {
      errors.durationMinutes = "Duration cannot exceed 1440 minutes (24 hours).";
    }
  }

  if (data.description && data.description.length > 2000) {
    errors.description = "Description cannot exceed 2000 characters.";
  }

  if (data.instructions && data.instructions.length > 10000) {
    errors.instructions = "Instructions cannot exceed 10,000 characters.";
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateTestConfiguration(data: {
  durationMinutes: number | string;
  attemptLimit: number | string;
  negativeMarking: boolean;
  defaultNegativeMarks: number | string;
}): ValidationResult {
  const errors: Record<string, string> = {};

  const dur =
    typeof data.durationMinutes === "number"
      ? data.durationMinutes
      : parseInt(data.durationMinutes, 10);
  if (isNaN(dur) || dur < 1) {
    errors.durationMinutes = "Duration must be at least 1 minute.";
  } else if (dur > 1440) {
    errors.durationMinutes = "Duration cannot exceed 1440 minutes (24 hours).";
  }

  const attempts =
    typeof data.attemptLimit === "number" ? data.attemptLimit : parseInt(data.attemptLimit, 10);
  if (isNaN(attempts) || attempts < 1) {
    errors.attemptLimit = "Attempt limit must be at least 1.";
  } else if (attempts > 100) {
    errors.attemptLimit = "Attempt limit cannot exceed 100.";
  }

  if (data.negativeMarking) {
    const negMarks =
      typeof data.defaultNegativeMarks === "number"
        ? data.defaultNegativeMarks
        : parseFloat(data.defaultNegativeMarks);
    if (isNaN(negMarks) || negMarks < 0) {
      errors.defaultNegativeMarks = "Default negative marks cannot be negative.";
    } else if (negMarks > 100) {
      errors.defaultNegativeMarks = "Negative deduction cannot exceed 100 points.";
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateTestScheduling(data: {
  hasSchedule: boolean;
  startTime: string;
  endTime: string;
}): ValidationResult {
  const errors: Record<string, string> = {};

  if (!data.hasSchedule) {
    return { isValid: true, errors: {} };
  }

  if (!data.startTime) {
    errors.startTime = "Start time is required when scheduling is enabled.";
  }
  if (!data.endTime) {
    errors.endTime = "End time is required when scheduling is enabled.";
  }

  if (data.startTime && data.endTime) {
    const start = new Date(data.startTime);
    const end = new Date(data.endTime);

    if (isNaN(start.getTime())) {
      errors.startTime = "Invalid start datetime.";
    }
    if (isNaN(end.getTime())) {
      errors.endTime = "Invalid end datetime.";
    }

    if (!isNaN(start.getTime()) && !isNaN(end.getTime())) {
      if (start >= end) {
        errors.endTime = "End time must be strictly after Start time.";
      }
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}
