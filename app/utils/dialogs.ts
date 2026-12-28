// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

import { isAndroid, Utils } from '@nativescript/core';
import { l } from '@nativescript-community/l';
import {
  confirm as confirmNative,
  alert as alertNative,
  action as actionNative,
  prompt as promptNative,
} from '@nativescript/core/ui/dialogs';
import type {
  ActionOptions as CoreActionOptions,
  AlertOptions as CoreAlertOptions,
  ConfirmOptions as CoreConfirmOptions,
  PromptOptions as CorePromptOptions,
} from '@nativescript/core/ui/dialogs';

// Other core options (neutralButtonText, cancelable, theme...) do nothing in the Android dialog
export type AlertOptions = Pick<CoreAlertOptions, 'title' | 'message' | 'okButtonText'>;
export type ConfirmOptions = Pick<
  CoreConfirmOptions,
  'title' | 'message' | 'okButtonText' | 'cancelButtonText'
>;
export type PromptOptions = ConfirmOptions & Pick<CorePromptOptions, 'defaultText'>;
export type ActionOptions = Pick<CoreActionOptions, 'title' | 'message' | 'cancelButtonText'> & {
  actions: string[];
};

interface MaterialDialogOptions<Result, Content extends android.view.View> {
  title?: string;
  message?: string;
  /** The dialog resolves with the tapped item */
  items?: Result[];
  view?: (context: android.content.Context) => Content;
  okButtonText?: string;
  cancelButtonText?: string;
  /** Result of the OK button */
  ok?: (content: Content | undefined) => Result;
  /** Result of closing the dialog in any other way */
  dismissed?: Result;
}

// The core builds framework dialogs on Android, which take no Material 3 theme
const showMaterialDialog = <
  Result extends string | boolean | null | void,
  Content extends android.view.View = android.view.View,
>({
  title,
  message,
  items,
  view,
  okButtonText,
  cancelButtonText,
  ok,
  dismissed,
}: MaterialDialogOptions<Result, Content>): Promise<Result> =>
  new Promise<Result>(resolve => {
    const { DialogInterface } = android.content;
    const builder = new com.google.android.material.dialog.MaterialAlertDialogBuilder(
      Utils.android.getCurrentActivity()
    );
    if (title) builder.setTitle(title);
    // A message would hide the items
    if (items) {
      builder.setItems(
        items as string[],
        new DialogInterface.OnClickListener({ onClick: (d, i) => resolve(items[i]) })
      );
    } else if (message) {
      builder.setMessage(message);
    }
    const content = view?.(builder.getContext());
    if (content) builder.setView(content);
    if (okButtonText) {
      builder.setPositiveButton(
        okButtonText,
        new DialogInterface.OnClickListener({ onClick: () => resolve(ok?.(content)) })
      );
    }
    // Closes the dialog without a listener
    if (cancelButtonText) builder.setNegativeButton(cancelButtonText, null);
    // Also fires after OK, which has resolved by then
    builder.setOnDismissListener(
      new DialogInterface.OnDismissListener({ onDismiss: () => resolve(dismissed) })
    );
    const dialog = builder.create();
    // Otherwise the keyboard waits for a tap on the field
    if (content) {
      dialog
        .getWindow()
        .setSoftInputMode(android.view.WindowManager.LayoutParams.SOFT_INPUT_STATE_VISIBLE);
    }
    dialog.show();
  });

/**
 * Show confirmation dialog
 *
 * @param options - Dialog options
 * @param options.title - Dialog title
 * @param options.message - Dialog message
 * @param [options.okButtonText='OK'] - OK button text
 * @param [options.cancelButtonText='Cancel'] - Cancel button text
 * @returns True if OK was pressed, false otherwise
 */
export function confirm(options: ConfirmOptions): Promise<boolean> {
  options = { okButtonText: l('dialog.ok'), cancelButtonText: l('dialog.cancel'), ...options };
  if (!isAndroid) return confirmNative(options);
  return showMaterialDialog({ ...options, ok: () => true, dismissed: false });
}

/**
 * Show alert dialog
 *
 * @param options - Dialog options
 * @param options.title - Dialog title
 * @param options.message - Dialog message
 * @param [options.okButtonText='OK'] - OK button text
 */
export function alert(options: AlertOptions): Promise<void> {
  options = { okButtonText: l('dialog.ok'), ...options };
  return isAndroid ? showMaterialDialog(options) : alertNative(options);
}

/**
 * Show action sheet dialog
 *
 * @param options - Dialog options
 * @param options.title - Dialog title
 * @param [options.message] - Dialog message, iOS only
 * @param [options.cancelButtonText='Cancel'] - Cancel button text
 * @param options.actions - Array of action button texts
 * @returns Selected action text or cancelButtonText
 */
export function action(options: ActionOptions): Promise<string> {
  options = { cancelButtonText: l('dialog.cancel'), ...options };
  if (!isAndroid) return actionNative(options);
  return showMaterialDialog({
    ...options,
    items: options.actions,
    dismissed: options.cancelButtonText,
  });
}

/**
 * Show a dialog with a text field
 *
 * @param options - Dialog options
 * @param [options.title] - Dialog title
 * @param [options.message] - Dialog message
 * @param [options.defaultText] - Initial text of the field
 * @param [options.okButtonText='OK'] - OK button text
 * @param [options.cancelButtonText='Cancel'] - Cancel button text
 * @returns The text if OK was pressed, null otherwise
 */
export function prompt(options: PromptOptions): Promise<string | null> {
  options = {
    defaultText: '',
    okButtonText: l('dialog.ok'),
    cancelButtonText: l('dialog.cancel'),
    ...options,
  };
  if (!isAndroid) return promptNative(options).then(({ result, text }) => (result ? text : null));
  const { TextInputLayout, TextInputEditText } = com.google.android.material.textfield;
  return showMaterialDialog({
    ...options,
    view: context => {
      const layout = new TextInputLayout(context);
      // The dialog's own content inset
      const inset = Utils.layout.toDevicePixels(24);
      layout.setPadding(inset, 0, inset, 0);
      const input = new TextInputEditText(layout.getContext());
      input.setSingleLine(true);
      input.setText(options.defaultText);
      input.selectAll();
      layout.addView(input);
      input.requestFocus();
      return layout;
    },
    ok: layout => String(layout.getEditText().getText()),
    dismissed: null,
  });
}
