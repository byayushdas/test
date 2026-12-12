import { backendRequest } from '../lib/backendApi';
import type { KycStatus, UserRole } from '../types/database';

export type { UserRole, KycStatus };

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  uniqueId: string | null;
}

export interface AuthResponse {
  message: string;
  token: string;
  userId?: string;
  supabaseAccessToken?: string | null;
  user: AuthUser;
}

export interface FullProfile {
  _id: string;
  id: string;
  name: string;
  email: string | null;
  role: UserRole;
  roleId: string | null;
  uniqueId: string | null;
  averageRating: number;
  reviewCount: number;
  kycStatus: string;
  farmDetails?: Record<string, any>;
  processorDetails?: Record<string, any>;
  distributorDetails?: Record<string, any>;
  retailerDetails?: Record<string, any>;
  kycDetails?: Record<string, any>;
  bankDetails?: Record<string, any>;
  regDate?: string;
  createdAt?: string;
  updatedAt?: string;
}

function createNestedProfileModel(sectionKey: keyof FullProfile) {
  return {
    endpoint: '/api/profile',

    async findByUserId(userId: string): Promise<Record<string, any> | null> {
      const profile = await ProfileModel.findById(userId);
      return (profile?.[sectionKey] as Record<string, any>) || null;
    },

    async upsertByUserId(userId: string, payload: Record<string, any>): Promise<FullProfile> {
      return backendRequest<FullProfile>(`/api/profile/${encodeURIComponent(userId)}`, {
        method: 'PUT',
        body: JSON.stringify({ [sectionKey]: payload }),
      });
    },
  };
}

export const ProfileModel = {
  endpoint: '/api/profile',

  async findById(id: string): Promise<FullProfile | null> {
    try {
      return await backendRequest<FullProfile>(`/api/profile/${encodeURIComponent(id)}`);
    } catch (err: any) {
      if (err.message?.toLowerCase().includes('not found') || err.message?.includes('404')) {
        return null;
      }
      throw err;
    }
  },

  async findByUniqueId(uniqueId: string): Promise<FullProfile | null> {
    return this.findById(uniqueId);
  },

  async updateById(id: string, payload: Partial<FullProfile>): Promise<FullProfile> {
    return backendRequest<FullProfile>(`/api/profile/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async signup(payload: {
    name: string;
    email: string;
    password: string;
    role: UserRole | string;
  }): Promise<AuthResponse> {
    return backendRequest<AuthResponse>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async login(payload: { email: string; password: string }): Promise<AuthResponse> {
    return backendRequest<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};

export const PublicProfileModel = {
  endpoint: '/api/profile',

  findById(id: string): Promise<FullProfile | null> {
    return ProfileModel.findById(id);
  },
};

export const FarmerProfileModel = createNestedProfileModel('farmDetails');
export const ProcessorProfileModel = createNestedProfileModel('processorDetails');
export const DistributorProfileModel = createNestedProfileModel('distributorDetails');
export const RetailerProfileModel = createNestedProfileModel('retailerDetails');

export const KycRecordModel = {
  ...createNestedProfileModel('kycDetails'),
  findLatestByUserId(userId: string) {
    return this.findByUserId(userId);
  },
};

export const BankAccountModel = {
  ...createNestedProfileModel('bankDetails'),
};

export default ProfileModel;
