import type { NextApiRequest, NextApiResponse } from 'next';
import { supabaseAdmin } from '@/lib/supabaseServer';
import { ProfileRepo } from '@/server/dbModels';
import { generateUniqueId } from '@/server/supplyChain';
import type { UserRole } from '@/types/database';

const ALLOWED_ROLES: UserRole[] = ['FARMER', 'PROCESSOR', 'DISTRIBUTOR', 'RETAILER'];

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ message: 'Method not allowed' });
  }

  try {
    const { name, email, password, role } = req.body;

    if (!name || !email || !password || !role) {
      return res.status(400).json({ message: 'Missing required fields' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const normalizedRole = String(role).trim().toUpperCase() as UserRole;

    if (!ALLOWED_ROLES.includes(normalizedRole)) {
      return res.status(400).json({ message: 'Invalid role selected' });
    }

    const existingUser = await ProfileRepo.findByEmail(normalizedEmail);
    if (existingUser) {
      return res.status(400).json({ message: 'user already registered' });
    }

    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: normalizedEmail,
      password: String(password),
      email_confirm: true,
      user_metadata: {
        name: String(name).trim(),
        role: normalizedRole,
      },
    });

    if (authError || !authData?.user) {
      const msg = authError?.message || 'Failed to create user';
      const statusCode = msg.toLowerCase().includes('already') ? 400 : 500;
      return res.status(statusCode).json({ message: msg });
    }

    const uniqueId = await generateUniqueId(normalizedRole);
    const existingProfile = await ProfileRepo.findById(authData.user.id);

    const profile = existingProfile
      ? await ProfileRepo.updateById(authData.user.id, {
          name: String(name).trim(),
          role: normalizedRole,
          unique_id: uniqueId,
        })
      : await ProfileRepo.create({
          id: authData.user.id,
          name: String(name).trim(),
          email: normalizedEmail,
          role: normalizedRole,
          unique_id: uniqueId,
        });

    return res.status(201).json({
      message: 'User created successfully',
      userId: profile.id,
      user: {
        id: profile.id,
        name: profile.name,
        role: profile.role,
        email: profile.email,
        uniqueId: profile.unique_id,
      },
    });
  } catch (error) {
    console.error('Signup error:', error);
    return res.status(500).json({ message: 'Internal server error' });
  }
}
