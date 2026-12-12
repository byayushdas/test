import type { NextApiRequest, NextApiResponse } from 'next';
import { createUserClient } from '@/lib/supabaseServer';
import { ProfileRepo } from '@/server/dbModels';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ message: 'Method not allowed' });
  }

  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const anonClient = createUserClient();
    const { data: authData, error: authError } = await anonClient.auth.signInWithPassword({
      email: normalizedEmail,
      password: String(password),
    });

    if (authError || !authData?.user) {
      return res.status(401).json({ message: authError?.message || 'Invalid credentials' });
    }

    const profile = await ProfileRepo.findById(authData.user.id);
    if (!profile) {
      return res.status(404).json({ message: 'account profile not found' });
    }

    return res.status(200).json({
      message: 'Login successful',
      supabaseAccessToken: authData.session?.access_token || null,
      user: {
        id: profile.id,
        name: profile.name,
        email: profile.email,
        role: profile.role,
        uniqueId: profile.unique_id,
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ message: 'Internal server error' });
  }
}
