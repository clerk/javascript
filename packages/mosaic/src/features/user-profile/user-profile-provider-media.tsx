import { ProviderIcon } from '../../blocks/provider-icon';
import { IconFrame } from '../../components/icon';
import { Section } from '../../components/section';

export function UserProfileProviderMedia({
  provider,
  iconId,
  iconUrl,
  monochromeIcon,
}: {
  provider: string;
  iconId?: string;
  iconUrl?: string;
  monochromeIcon?: boolean;
}) {
  return (
    <Section.Media size='lg'>
      <IconFrame
        filled
        bordered={false}
      >
        <ProviderIcon
          id={iconId}
          name={provider}
          iconUrl={iconUrl}
          monochromeIcon={monochromeIcon}
        />
      </IconFrame>
    </Section.Media>
  );
}
