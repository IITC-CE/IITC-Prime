// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

import {
  Button,
  Color,
  Property,
  Utils,
  booleanConverter,
  colorProperty,
  fontInternalProperty,
  type Style,
} from '@nativescript/core';
import { ACCENT_COLOR } from './ui';

const accent = new Color(ACCENT_COLOR);

type ButtonVariant = 'filled' | 'tinted' | 'plain';

declare module '@nativescript/core/ui/button' {
  interface Button {
    // getDefault and setNative handlers, missing from the core typings
    [handler: symbol]: (value?: unknown) => unknown;
  }
}

/**
 * Button drawn by UIButtonConfiguration, iOS only. Button writes the title and color per state,
 * which overrides a configuration, so they go into the configuration instead.
 * Of the CSS background only background-color and border-radius are drawn.
 */
export class SystemButton extends Button {
  nativeViewProtected: UIButton;
  variant: ButtonVariant;
  destructive: boolean;
  icon: boolean;
  // From the iOS View
  _nativeBackgroundState: 'unset' | 'invalid' | 'drawn';
  _configuredWidth: number | undefined;

  constructor() {
    super();
    // Keeps the theme's ".ns-dark Button" background and color off it
    this.cssType = 'SystemButton';
  }

  _setNativeText(): void {
    this._configure();
  }

  _setColor(): void {
    this._configure();
  }

  [fontInternalProperty.setNative](value: unknown): void {
    super[fontInternalProperty.setNative](value);
    this._configure();
  }

  // After a width change, e.g. a rotation, the title stays where the last configuration update
  // put it. iOS 26 ignores the same configuration set again, so it is cleared first
  layoutNativeView(left: number, top: number, right: number, bottom: number): void {
    super.layoutNativeView(left, top, right, bottom);
    const button = this.nativeViewProtected;
    if (!button) return;
    const width = button.bounds.size.width;
    if (width === this._configuredWidth) return;
    this._configuredWidth = width;
    button.configuration = null;
    this._configure();
  }

  // UIKit would move a view backgroundColor into the configuration with its own corner radius
  _redrawNativeBackground(): void {
    this._configure();
    this._nativeBackgroundState = 'drawn';
  }

  _configure(): void {
    const button = this.nativeViewProtected;
    if (!button) return;
    const { variant, destructive, icon } = this;
    const liquidGlass = Utils.supportsGlass();
    const Config = UIButtonConfiguration;
    let config;
    if (variant === 'plain') config = Config.plainButtonConfiguration();
    else if (variant === 'filled') {
      config = liquidGlass
        ? Config.prominentGlassButtonConfiguration()
        : Config.filledButtonConfiguration();
    } else {
      config = liquidGlass ? Config.glassButtonConfiguration() : Config.tintedButtonConfiguration();
    }
    config.title = this.text ?? '';

    const { backgroundColor, backgroundInternal, fontInternal, color } = this.style;
    if (backgroundColor?.a > 0) {
      const background = config.background;
      background.backgroundColor = backgroundColor.ios;
      background.cornerRadius = Utils.layout.toDeviceIndependentPixels(
        backgroundInternal.borderTopLeftRadius
      );
      config.background = background;
      config.cornerStyle = UIButtonConfigurationCornerStyle.Fixed;
    } else if (icon) {
      // A capsule, as system icon buttons are
      config.cornerStyle = UIButtonConfigurationCornerStyle.Capsule;
    }

    if (icon && fontInternal) {
      const font = fontInternal.getUIFont(button.titleLabel.font);
      config.titleTextAttributesTransformer = attributes => {
        const result = attributes.mutableCopy();
        result.setObjectForKey(font, NSFontAttributeName);
        return result;
      };
      config.contentInsets = NSDirectionalEdgeInsetsZero;
    } else {
      // Text takes the system font and size, as in system sheets
      config.buttonSize = UIButtonConfigurationSize.Large;
    }

    // Css or higher: an inherited color is the page's text color, not meant for the button
    const ownColor =
      (this.style as Style & Record<symbol, number | undefined>)[colorProperty.sourceKey] >= 2
        ? color
        : null;
    // Liquid Glass titles don't follow the tint; a filled one lies on it
    const foreground =
      ownColor?.ios ??
      (liquidGlass && destructive && variant !== 'filled' ? UIColor.systemRedColor : null);
    if (foreground) config.baseForegroundColor = foreground;

    // The tinted fill follows the appearance, while the app is always dark
    button.overrideUserInterfaceStyle = UIUserInterfaceStyle.Dark;
    button.tintColor = destructive ? UIColor.systemRedColor : accent.ios;
    button.configuration = config;
  }
}

const reconfigure = <T>(name: string, defaultValue: T, valueConverter?: (value: string) => T) =>
  new Property<SystemButton, T>({
    name,
    defaultValue,
    valueConverter,
    valueChanged: view => view._configure(),
  }).register(SystemButton);

reconfigure<ButtonVariant>('variant', 'tinted');
reconfigure('destructive', false, booleanConverter);
reconfigure('icon', false, booleanConverter);
