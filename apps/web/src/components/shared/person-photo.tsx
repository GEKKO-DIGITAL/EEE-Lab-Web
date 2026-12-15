import { PersonPhotoImage, type Photo } from "./person-photo-image";

type Props = Omit<React.ComponentProps<typeof PersonPhotoImage>, "person"> & { person: Photo };

/**
 * Server-safe entry point for a person's photo. Callers often hold a full profile (bio, message,
 * publication lists…); only the three fields the image needs cross into the client component, so
 * the rest is never serialized into the page's RSC payload.
 */
export function PersonPhoto({ person, ...props }: Props) {
  return (
    <PersonPhotoImage
      person={{ photoPath: person.photoPath, type: person.type, fullName: person.fullName }}
      {...props}
    />
  );
}
