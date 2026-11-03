import type { z } from 'zod';
import type {
  createdInviteSchema,
  createInviteSchema,
  invitePreviewSchema,
  inviteSchema,
  invitesListSchema,
  inviteTokenSchema,
  registrationResultSchema,
  registrationSchema,
  userSchema,
  usersListSchema,
} from './schemas';

export type UserType = z.infer<typeof userSchema>;
export type UsersListType = z.infer<typeof usersListSchema>;
export type CreateInviteType = z.infer<typeof createInviteSchema>;
export type InviteType = z.infer<typeof inviteSchema>;
export type InvitesListType = z.infer<typeof invitesListSchema>;
export type CreatedInviteType = z.infer<typeof createdInviteSchema>;
export type InviteTokenType = z.infer<typeof inviteTokenSchema>;
export type InvitePreviewType = z.infer<typeof invitePreviewSchema>;
export type RegistrationType = z.infer<typeof registrationSchema>;
export type RegistrationResultType = z.infer<typeof registrationResultSchema>;
