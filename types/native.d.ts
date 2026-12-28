// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

/// <reference types="@nativescript/types" />
// com.caverock.androidsvg: the entry typings of the package do not load it
/// <reference path="../node_modules/@nativescript-community/ui-svg/typings/android.d.ts" />

interface ArrayBufferConstructor {
  // Added by the Android runtime
  from(buffer: java.nio.ByteBuffer): ArrayBuffer;
}

// Added by the iOS runtime to every native class
declare namespace NSObject {
  type Extended<Base extends abstract new (...args: never[]) => object, Methods> = Omit<
    Base,
    'new' | 'alloc'
  > & {
    new (): InstanceType<Base> & Methods;
    new: () => InstanceType<Base> & Methods;
    alloc: () => InstanceType<Base> & Methods;
  };

  function extend<Base extends abstract new (...args: never[]) => object, Methods extends object>(
    this: Base,
    methods: Methods & ThisType<InstanceType<Base> & Methods & { super: InstanceType<Base> }>,
    options?: { name?: string; protocols?: unknown[] }
  ): Extended<Base, Methods>;
}

declare function UIEdgeInsetsMake(
  top: number,
  left: number,
  bottom: number,
  right: number
): UIEdgeInsets;

// The parts of SVGKit the app uses. The typings in ui-svg also declare Node, Element and Document,
// which would clash with the DOM ones
declare class SVGKSourceString extends NSObject {
  static sourceFromContentsOfString(rawString: string): SVGKSourceString;
}

declare class SVGKImage extends NSObject {
  static imageWithSource(source: SVGKSourceString): SVGKImage | null;
  readonly DOMTree: NSObject | null;
  readonly UIImage: UIImage;
  size: CGSize;
  hasSize(): boolean;
}

// App_Resources/iOS/src/TileSchemeHandler.swift
declare class TileSchemeHandler extends NSObject implements WKURLSchemeHandler {
  static alloc(): TileSchemeHandler;
  initWithCacheDirectoryCapacityUserAgentHosts(
    cacheDirectory: NSURL,
    capacity: number,
    userAgent: string,
    hosts: NSArray<string> | string[]
  ): this;
  clear(): void;
  webViewStartURLSchemeTask(webView: WKWebView, urlSchemeTask: WKURLSchemeTask): void;
  webViewStopURLSchemeTask(webView: WKWebView, urlSchemeTask: WKURLSchemeTask): void;
}

// App_Resources/Android/src/main/java/org/exarhteam/iitcprime/TileFetcher.java
declare namespace org.exarhteam.iitcprime {
  class TileFetcher extends java.lang.Object {
    constructor(
      cacheDir: java.io.File,
      maxSize: number,
      userAgent: string,
      hosts: androidNative.Array<string>
    );
    clear(): void;
  }
}
