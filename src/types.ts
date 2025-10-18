export type User = {
  id?: number;
  name: string;
  email: string;
  password: string;
  referral_code?: string;
  points?: number;
  referred_by?: string | null;
};
