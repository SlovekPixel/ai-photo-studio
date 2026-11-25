// Generouted, changes to this file will be overridden
/* eslint-disable */

import { components, hooks, utils } from '@generouted/react-router/client'

export type Path =
  | `/`
  | `/gallery`
  | `/generations`
  | `/generations/gpt-covers`
  | `/generations/gpt-funnel-adaptive`
  | `/generations/history`
  | `/generations/history/:id`
  | `/generations/nbp-covers`
  | `/generations/nbp-funnel`
  | `/generations/nbp-funnel-adaptive`
  | `/generations/seedream-covers`
  | `/generations/seedream-funnel-adaptive`
  | `/generations/seedvr2-upscale`
  | `/invite/:token`
  | `/login`
  | `/logo`
  | `/logo/svg`
  | `/logs`
  | `/settings`
  | `/users`

export type Params = {
  '/generations/history/:id': { id: string }
  '/invite/:token': { token: string }
}

export type ModalPath = never

export const { Link, Navigate } = components<Path, Params>()
export const { useModals, useNavigate, useParams } = hooks<Path, Params, ModalPath>()
export const { redirect } = utils<Path, Params>()
