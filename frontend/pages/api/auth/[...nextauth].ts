import NextAuth, { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import { createUserClient } from '@/lib/supabaseServer';
import { ProfileRepo } from '@/server/dbModels';

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        email: { label: 'Email', type: 'email', placeholder: 'Email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          throw new Error('Invalid credentials');
        }

        const normalizedEmail = credentials.email.trim().toLowerCase();
        const anonClient = createUserClient();

        const { data: authData, error: authError } = await anonClient.auth.signInWithPassword({
          email: normalizedEmail,
          password: credentials.password,
        });

        if (authError || !authData?.user) {
          throw new Error('Invalid credentials');
        }

        const profile = await ProfileRepo.findById(authData.user.id);
        if (!profile) {
          throw new Error('Invalid credentials');
        }

        const uniqueId = profile.unique_id || undefined;
        return {
          id: profile.id,
          name: profile.name,
          email: profile.email || normalizedEmail,
          role: profile.role,
          farmerId: profile.role === 'FARMER' ? uniqueId : undefined,
          processorId: profile.role === 'PROCESSOR' ? uniqueId : undefined,
          distributorId: profile.role === 'DISTRIBUTOR' ? uniqueId : undefined,
          retailerId: profile.role === 'RETAILER' ? uniqueId : undefined,
          walletAddress: null,
          image: profile.profile_photo_url || null,
        };
      },
    }),
  ],
  pages: {
    signIn: '/',
  },
  session: {
    strategy: 'jwt',
  },
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.farmerId = user.farmerId;
        token.processorId = user.processorId;
        token.distributorId = user.distributorId;
        token.retailerId = user.retailerId;
        token.walletAddress = user.walletAddress;
        token.picture = user.image;
      }

      if (trigger === 'update' && session?.walletAddress !== undefined) {
        token.walletAddress = session.walletAddress;
      }
      if (trigger === 'update' && session?.image !== undefined) {
        token.picture = session.image;
      }

      return token;
    },
    async session({ session, token }) {
      if (token && session.user) {
        session.user.id = token.id;
        session.user.role = token.role;
        session.user.farmerId = token.farmerId;
        session.user.processorId = token.processorId;
        session.user.distributorId = token.distributorId;
        session.user.retailerId = token.retailerId;
        session.user.walletAddress = token.walletAddress;
        session.user.image = token.picture as string | null;
      }
      return session;
    },
    async redirect({ url, baseUrl }) {
      if (url.startsWith('/')) return `${baseUrl}${url}`;
      try {
        if (new URL(url).origin === new URL(baseUrl).origin) return url;
      } catch (_e) {}
      return baseUrl;
    },
  },
  secret: process.env.NEXTAUTH_SECRET || 'supersecret',
};

export default NextAuth(authOptions);
