// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

// Each function writes a PNG that fits in `size` x `size` DIPs at the screen density and returns
// false if the source cannot be decoded. A raster is decoded at the reduced size, so its memory
// does not depend on its dimensions.

import { isAndroid, Screen } from '@nativescript/core';

const writeIOSPng = (image: UIImage | null, destPath: string) =>
  !!image && !!UIImagePNGRepresentation(image)?.writeToFileAtomically(destPath, true);

// Recycles the bitmap: its pixels live outside the JS heap, which a burst of icons does not grow
// enough to trigger a collection
const writeAndroidPng = (bitmap: android.graphics.Bitmap, destPath: string) => {
  try {
    const out = new java.io.FileOutputStream(destPath);
    try {
      return bitmap.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, out);
    } finally {
      out.close();
    }
  } finally {
    bitmap.recycle();
  }
};

const iosRaster = (srcPath: string, destPath: string, size: number) => {
  const source = CGImageSourceCreateWithURL(NSURL.fileURLWithPath(srcPath), null);
  if (!source) return false;
  const options = NSDictionary.dictionaryWithObjectsForKeys(
    [true, true, Math.round(size * Screen.mainScreen.scale)],
    [
      kCGImageSourceCreateThumbnailFromImageAlways,
      kCGImageSourceCreateThumbnailWithTransform,
      kCGImageSourceThumbnailMaxPixelSize,
    ]
  );
  const thumbnail = CGImageSourceCreateThumbnailAtIndex(source, 0, options);
  return !!thumbnail && writeIOSPng(UIImage.imageWithCGImage(thumbnail), destPath);
};

const androidRaster = (srcPath: string, destPath: string, size: number) => {
  const { BitmapFactory, Bitmap } = android.graphics;
  const maxPx = Math.round(size * Screen.mainScreen.scale);
  const options = new BitmapFactory.Options();
  options.inJustDecodeBounds = true;
  BitmapFactory.decodeFile(srcPath, options);
  const longest = Math.max(options.outWidth, options.outHeight);
  if (longest <= 0) return false;

  let sampleSize = 1;
  while (longest / (sampleSize * 2) >= maxPx) sampleSize *= 2;
  options.inJustDecodeBounds = false;
  options.inSampleSize = sampleSize;
  let bitmap = BitmapFactory.decodeFile(srcPath, options);
  if (!bitmap) return false;

  const scale = maxPx / Math.max(bitmap.getWidth(), bitmap.getHeight());
  if (scale < 1) {
    const sampled = bitmap;
    bitmap = Bitmap.createScaledBitmap(
      sampled,
      Math.max(1, Math.round(sampled.getWidth() * scale)),
      Math.max(1, Math.round(sampled.getHeight() * scale)),
      true
    );
    if (bitmap !== sampled) sampled.recycle();
  }
  return writeAndroidPng(bitmap, destPath);
};

const iosSvg = (svg: string, destPath: string, size: number) => {
  const image = SVGKImage.imageWithSource(SVGKSourceString.sourceFromContentsOfString(svg));
  if (!image?.DOMTree) return false;
  // Rendered at the screen scale, so the size is in points. Not scaleToFitInside: when shrinking
  // it fits the shorter side, and a long narrow SVG stays thousands of points wide
  const { width, height } = image.hasSize() ? image.size : { width: size, height: size };
  if (!(width > 0 && height > 0)) return false;
  const scale = size / Math.max(width, height);
  image.size = CGSizeMake(width * scale, height * scale);
  return writeIOSPng(image.UIImage, destPath);
};

const androidSvg = (svg: string, destPath: string, size: number) => {
  const { SVG, RenderOptions } = com.caverock.androidsvg;
  const { Bitmap, Canvas } = android.graphics;
  const document = SVG.getFromString(svg);
  const viewBox = document.getDocumentViewBox();
  let width = viewBox ? viewBox.width() : document.getDocumentWidth();
  let height = viewBox ? viewBox.height() : document.getDocumentHeight();
  if (!(width > 0 && height > 0)) width = height = 1;
  // A document with its own width and height, or without a viewBox, is drawn at its own size
  // instead of scaled to the bitmap
  if (!viewBox) document.setDocumentViewBox(0, 0, width, height);
  document.setDocumentWidth('100%');
  document.setDocumentHeight('100%');

  const scale = Math.round(size * Screen.mainScreen.scale) / Math.max(width, height);
  const bitmapWidth = Math.max(1, Math.round(width * scale));
  const bitmapHeight = Math.max(1, Math.round(height * scale));
  const bitmap = Bitmap.createBitmap(bitmapWidth, bitmapHeight, Bitmap.Config.ARGB_8888);
  document.renderToCanvas(
    new Canvas(bitmap),
    new RenderOptions().viewPort(0, 0, bitmapWidth, bitmapHeight)
  );
  return writeAndroidPng(bitmap, destPath);
};

/**
 * @param srcPath PNG, JPEG, GIF or WebP file
 * @param size In DIPs
 */
export const writeRasterThumbnail = (srcPath: string, destPath: string, size: number): boolean => {
  try {
    return (isAndroid ? androidRaster : iosRaster)(srcPath, destPath, size);
  } catch (error) {
    console.error('Failed to decode icon:', error);
    return false;
  }
};

/**
 * @param svg SVG markup
 * @param size In DIPs
 */
export const writeSvgThumbnail = (svg: string, destPath: string, size: number): boolean => {
  try {
    return (isAndroid ? androidSvg : iosSvg)(svg, destPath, size);
  } catch (error) {
    console.error('Failed to render SVG icon:', error);
    return false;
  }
};

/**
 * @param base64 Data without whitespace
 * @returns false if the data cannot be decoded or written
 */
export const writeBase64File = (base64: string, destPath: string): boolean => {
  try {
    if (isAndroid) {
      const out = new java.io.FileOutputStream(destPath);
      try {
        out.write(android.util.Base64.decode(base64, android.util.Base64.DEFAULT));
      } finally {
        out.close();
      }
      return true;
    }
    const data = NSData.alloc().initWithBase64EncodedStringOptions(
      base64,
      0 as NSDataBase64DecodingOptions
    );
    return !!data?.writeToFileAtomically(destPath, true);
  } catch (error) {
    console.error('Failed to decode icon data:', error);
    return false;
  }
};
