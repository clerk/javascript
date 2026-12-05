import { Icon, IconFrame } from '../../components/icon';
import { Section } from '../../components/section';
import type { IconComponent } from '../../icons/glyph';
import { styles } from './user-profile-profile-panel.styles';

export function UserProfileProviderIcon({ glyph }: { glyph: IconComponent }) {
  return (
    <Section.Media size='lg'>
      <IconFrame
        filled
        bordered={false}
      >
        <Icon
          glyph={glyph}
          xstyle={styles.providerIcon}
        />
      </IconFrame>
    </Section.Media>
  );
}
