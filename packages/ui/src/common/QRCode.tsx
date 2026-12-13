import { QRCodeSVG } from 'qrcode.react';

import type { LocalizationKey } from '../customizables';
import { descriptors, Flex, useLocalizations } from '../customizables';
import type { PropsOfComponent } from '../styledSystem';

type QRCodeProps = PropsOfComponent<typeof Flex> & { url: string; label: LocalizationKey; size?: number };

export const QRCode = (props: QRCodeProps) => {
  const { size = 200, url, label, ...rest } = props;
  const { t } = useLocalizations();
  return (
    <Flex
      elementDescriptor={descriptors.qrCodeRow}
      {...rest}
    >
      <Flex
        elementDescriptor={descriptors.qrCodeContainer}
        sx={t => ({ backgroundColor: 'white', padding: t.space.$2x5 })}
      >
        <QRCodeSVG
          value={url || ''}
          size={size}
          aria-label={t(label)}
        />
      </Flex>
    </Flex>
  );
};
