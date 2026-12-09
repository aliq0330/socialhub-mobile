import type { ReactNode } from 'react';

import { Avatar, ListItem } from '@/shared/components';

import { displayNameOf, type PersonCard } from '../types';

interface PersonRowProps {
  person: PersonCard;
  subtitle?: string;
  online?: boolean;
  trailing?: ReactNode;
  onPress?: () => void;
}

/** One person in any list: photo, display name, @username and a trailing action. */
export function PersonRow({ person, subtitle, online, trailing, onPress }: PersonRowProps) {
  const name = displayNameOf(person);
  return (
    <ListItem
      title={name}
      subtitle={subtitle ?? `@${person.username}`}
      leading={<Avatar name={name} uri={person.avatarUrl} online={online} size={44} />}
      trailing={trailing}
      onPress={onPress}
    />
  );
}
