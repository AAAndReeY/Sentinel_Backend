import { SetMetadata } from '@nestjs/common';

/** Exige que el rol del usuario tenga el permiso `accion` sobre `modulo` (ver modules/role/permissions.ts) */
export const Can = (module: string, action: string) =>
  SetMetadata('permission', [module, action]);

/** Exige al menos uno de los permisos indicados. */
export const CanAny = (permissions: [string, string][]) =>
  SetMetadata('permission-any', permissions);
