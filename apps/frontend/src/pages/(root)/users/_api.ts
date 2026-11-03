import type {
  CreatedInviteType,
  CreateInviteType,
  InvitesListType,
  UsersListType,
  UserType,
} from 'types/users';
import { api } from '~/apiInstance';

export const getUsers = async () => api.get('users').json<UsersListType>();

export const disableUser = async (id: string) => api.post(`users/${id}/disable`).json<UserType>();

export const enableUser = async (id: string) => api.post(`users/${id}/enable`).json<UserType>();

export const deleteUser = async (id: string) => {
  await api.delete(`users/${id}`);
};

export const getInvites = async () => api.get('invites').json<InvitesListType>();

export const createInvite = async (payload: CreateInviteType) =>
  api.post('invites', { json: payload }).json<CreatedInviteType>();

export const revokeInvite = async (login: string) => {
  await api.delete(`invites/${encodeURIComponent(login)}`);
};
