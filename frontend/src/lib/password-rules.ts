export const DEFAULT_BASE_PASSWORD = 'Smsr@2026';

export interface PasswordRuleChecks {
  minLength: boolean;
  hasUpper: boolean;
  hasLower: boolean;
  hasNumber: boolean;
  hasSpecial: boolean;
  notDefault: boolean;
  isValid: boolean;
}

export function checkPasswordRules(password: string): PasswordRuleChecks {
  const minLength = password.length >= 8;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecial = /[^A-Za-z0-9\s]/.test(password);
  const notDefault = password !== DEFAULT_BASE_PASSWORD;
  const isValid =
    minLength && hasUpper && hasLower && hasNumber && hasSpecial && notDefault;

  return {
    minLength,
    hasUpper,
    hasLower,
    hasNumber,
    hasSpecial,
    notDefault,
    isValid,
  };
}

export function validatePasswordStrength(password: string): {
  valid: boolean;
  errorAr?: string;
  errorEn?: string;
} {
  const rules = checkPasswordRules(password);
  if (!rules.notDefault) {
    return {
      valid: false,
      errorAr: 'لازم تغيّر كلمة السر الافتراضية لكلمة سر جديدة خاصة بيك',
      errorEn: 'You must choose a new password different from the default password',
    };
  }
  if (!rules.minLength) {
    return {
      valid: false,
      errorAr: 'كلمة السر لازم تكون 8 حروف على الأقل',
      errorEn: 'Password must be at least 8 characters long',
    };
  }
  if (!rules.hasUpper || !rules.hasLower) {
    return {
      valid: false,
      errorAr: 'كلمة السر لازم تحتوي على حرف كبير وحرف صغير بالإنجليزي',
      errorEn: 'Password must include both uppercase and lowercase letters',
    };
  }
  if (!rules.hasNumber) {
    return {
      valid: false,
      errorAr: 'كلمة السر لازم تحتوي على رقم واحد على الأقل',
      errorEn: 'Password must include at least one number',
    };
  }
  if (!rules.hasSpecial) {
    return {
      valid: false,
      errorAr: 'كلمة السر لازم تحتوي على رمز خاص (مثل @ # $ !)',
      errorEn: 'Password must include at least one special character (e.g. @ # $ !)',
    };
  }
  return { valid: true };
}
