import { HttpStatus } from '@nestjs/common';
import { GALLERY_MESSAGES } from '~/modules/gallery/application/constants/gallery-messages';
import { ErrorWithDetails } from '~/shared/errors/error-with-details';

export const createNameTakenError = () =>
  new ErrorWithDetails({
    status: HttpStatus.CONFLICT,
    message: GALLERY_MESSAGES.nameTaken,
    details: GALLERY_MESSAGES.nameTakenDetails,
  });

export const createCategoryNameTakenError = () =>
  new ErrorWithDetails({
    status: HttpStatus.CONFLICT,
    message: GALLERY_MESSAGES.categoryNameTaken,
    details: GALLERY_MESSAGES.nameTakenDetails,
  });

export const createSetFullError = (count: number, adding: number) =>
  new ErrorWithDetails({
    status: HttpStatus.CONFLICT,
    message: GALLERY_MESSAGES.setFull,
    details: GALLERY_MESSAGES.setFullDetails(count, adding),
  });

/** Пропуска нет, он истёк, уже использован или выдан на другую генерацию — для того, кто качает, это одно и то же. */
export const createArchiveTicketInvalidError = () =>
  new ErrorWithDetails({
    status: HttpStatus.NOT_FOUND,
    message: GALLERY_MESSAGES.archiveTicketInvalid,
    details: GALLERY_MESSAGES.archiveTicketInvalidDetails,
  });

export const createStorageFullError = (usedBytes: number, addingBytes: number) =>
  new ErrorWithDetails({
    status: HttpStatus.CONFLICT,
    message: GALLERY_MESSAGES.storageFull,
    details: GALLERY_MESSAGES.storageFullDetails(usedBytes, addingBytes),
  });
