// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

import { isAndroid, isIOS } from '@nativescript/core';

/**
 * Clear all cookies from WebView
 * @returns Success status
 */
export async function clearWebViewCookies(): Promise<boolean> {
  try {
    if (isAndroid) {
      return await clearAndroidCookies();
    } else if (isIOS) {
      return await clearIOSCookies();
    }
    return false;
  } catch (error) {
    console.error('[CookieManager] Error clearing cookies:', error);
    return false;
  }
}

/**
 * Clear cookies on Android
 */
async function clearAndroidCookies(): Promise<boolean> {
  return new Promise(resolve => {
    try {
      const CookieManager = android.webkit.CookieManager.getInstance();
      CookieManager.removeAllCookies(
        new android.webkit.ValueCallback({
          onReceiveValue: success => {
            console.log('[Android] Cookies cleared:', success);
            // @ts-expect-error typed as java.lang.Boolean, which the runtime converts to a JS boolean
            resolve(success);
          },
        })
      );
    } catch (error) {
      console.error('[Android] Failed to clear cookies:', error);
      resolve(false);
    }
  });
}

/**
 * Clear cookies on iOS
 */
async function clearIOSCookies(): Promise<boolean> {
  return new Promise(resolve => {
    try {
      const dataStore = WKWebsiteDataStore.defaultDataStore();
      const dataTypes = NSSet.setWithArray([WKWebsiteDataTypeCookies]);
      const dateFrom = NSDate.dateWithTimeIntervalSince1970(0);

      // @ts-expect-error typed as a JS Date, but an NSDate works as well
      dataStore.removeDataOfTypesModifiedSinceCompletionHandler(dataTypes, dateFrom, () => {
        console.log('[iOS] Cookies cleared');
        resolve(true);
      });
    } catch (error) {
      console.error('[iOS] Failed to clear cookies:', error);
      resolve(false);
    }
  });
}
