use crate::i18n::tr;
use base64::{engine::general_purpose::STANDARD, Engine};
use image::metadata::Orientation;
use image::{
    DynamicImage, GenericImageView, ImageDecoder, ImageFormat, ImageReader, ImageResult, Limits,
    RgbaImage,
};
use std::fs;
use std::io::Cursor;
use std::path::Path;

pub const IMAGE_EXTENSIONS: &[&str] = &[
    "jpg", "jpeg", "jpe", "jfif", "pjpeg", "pjp", "png", "apng", "webp", "avif", "tiff", "tif",
    "gif", "bmp", "dib", "svg", "ico", "tga", "targa", "pnm", "pbm", "pgm", "ppm", "pam", "qoi",
    "dds", "hdr", "exr", "ff", "farbfeld", "heic", "heif", "hif", "heics", "heifs",
];

fn normalize_ext(ext: &str) -> String {
    ext.trim_start_matches('.').to_ascii_lowercase()
}

pub fn is_image_ext(ext: &str) -> bool {
    let ext = normalize_ext(ext);
    IMAGE_EXTENSIONS.contains(&ext.as_str())
}

pub fn is_image_file(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .map(is_image_ext)
        .unwrap_or(false)
}

pub fn is_heif_ext(ext: &str) -> bool {
    matches!(
        normalize_ext(ext).as_str(),
        "heic" | "heif" | "hif" | "heics" | "heifs"
    )
}

pub fn mime_from_ext(ext: &str) -> &'static str {
    match normalize_ext(ext).as_str() {
        "jpg" | "jpeg" | "jpe" | "jfif" | "pjpeg" | "pjp" => "image/jpeg",
        "png" | "apng" => "image/png",
        "webp" => "image/webp",
        "avif" => "image/avif",
        "tiff" | "tif" => "image/tiff",
        "gif" => "image/gif",
        "svg" => "image/svg+xml",
        "bmp" | "dib" => "image/bmp",
        "ico" => "image/x-icon",
        "heic" | "heics" => "image/heic",
        "heif" | "heifs" | "hif" => "image/heif",
        _ => "image/png",
    }
}

pub fn is_browser_displayable_ext(ext: &str) -> bool {
    matches!(
        normalize_ext(ext).as_str(),
        "jpg"
            | "jpeg"
            | "jpe"
            | "jfif"
            | "pjpeg"
            | "pjp"
            | "png"
            | "apng"
            | "webp"
            | "avif"
            | "gif"
            | "bmp"
            | "dib"
            | "svg"
            | "ico"
    )
}

pub fn decode_image(data: &[u8], ext: &str) -> Result<Option<DynamicImage>, String> {
    let ext = normalize_ext(ext);
    if ext == "svg" {
        return Ok(None);
    }
    if is_heif_ext(&ext) {
        return decode_heif(data).map(Some);
    }

    match decode_upright(data, &ext) {
        Ok(img) => Ok(Some(img)),
        Err(err) if is_browser_displayable_ext(&ext) => {
            eprintln!("[image] metadata decode failed for .{}: {}", ext, err);
            Ok(None)
        }
        Err(err) => Err(format!("{} (.{}): {}", tr("이미지 디코딩 실패", "Could not decode the image"), ext, err)),
    }
}

/// 휴대폰 사진은 옆으로 누운 채 저장되고 EXIF에 방향만 적혀 있어, 보이는 방향으로 돌려 놓는다.
fn decode_upright(data: &[u8], ext: &str) -> ImageResult<DynamicImage> {
    let mut reader = ImageReader::new(Cursor::new(data)).with_guessed_format()?;
    // TGA처럼 파일 앞부분에 표시가 없는 형식은 확장자로 안다
    if let (None, Some(format)) = (reader.format(), ImageFormat::from_extension(ext)) {
        reader.set_format(format);
    }
    let mut decoder = reader.into_decoder()?;
    // ImageReader::decode()와 같은 메모리 제한
    Limits::default().reserve(decoder.total_bytes())?;
    let orientation = decoder.orientation().unwrap_or(Orientation::NoTransforms);
    let mut img = DynamicImage::from_decoder(decoder)?;
    img.apply_orientation(orientation);
    Ok(img)
}

pub fn decode_raster_image(data: &[u8], ext: &str) -> Result<DynamicImage, String> {
    decode_image(data, ext)?
        .ok_or_else(|| format!("{}: .{}", tr("편집을 지원하지 않는 파일 형식", "Editing is not supported for this file type"), ext))
}

pub fn load_raster_image(path: &Path) -> Result<DynamicImage, String> {
    let data = fs::read(path).map_err(|e| e.to_string())?;
    let ext = path.extension().and_then(|e| e.to_str()).unwrap_or("");
    decode_raster_image(&data, ext)
}

pub fn data_url_for_display(
    data: &[u8],
    ext: &str,
    decoded: Option<&DynamicImage>,
) -> Result<String, String> {
    if is_browser_displayable_ext(ext) {
        let b64 = STANDARD.encode(data);
        return Ok(format!("data:{};base64,{}", mime_from_ext(ext), b64));
    }

    let img =
        decoded.ok_or_else(|| format!("{}: .{}", tr("이미지를 표시할 수 없습니다", "Could not display the image"), ext))?;
    dynamic_image_to_png_data_url(img)
}

pub fn dynamic_image_to_png_data_url(img: &DynamicImage) -> Result<String, String> {
    let mut buf = Cursor::new(Vec::new());
    img.write_to(&mut buf, ImageFormat::Png)
        .map_err(|e| format!("{}: {}", tr("PNG 변환 실패", "PNG conversion failed"), e))?;
    let b64 = STANDARD.encode(buf.into_inner());
    Ok(format!("data:image/png;base64,{}", b64))
}

fn decode_heif(data: &[u8]) -> Result<DynamicImage, String> {
    let decoded =
        heif_oxide::decode_bytes(data).map_err(|e| format!("{}: {}", tr("HEIC/HEIF 디코딩 실패", "Could not decode HEIC/HEIF"), e))?;
    let rgba = decoded.to_rgba8();
    let image = RgbaImage::from_raw(decoded.width, decoded.height, rgba)
        .ok_or_else(|| tr("HEIC/HEIF 픽셀 데이터가 올바르지 않습니다", "Invalid HEIC/HEIF pixel data").to_string())?;
    Ok(DynamicImage::ImageRgba8(image))
}

pub fn image_dimensions(img: Option<&DynamicImage>) -> (u32, u32) {
    img.map(GenericImageView::dimensions).unwrap_or((0, 0))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn opens_tga_by_extension() {
        let mut data = Cursor::new(Vec::new());
        DynamicImage::new_rgb8(3, 2).write_to(&mut data, ImageFormat::Tga).unwrap();
        let img = decode_raster_image(data.get_ref(), "TGA").unwrap();
        assert_eq!((img.width(), img.height()), (3, 2));
    }

    #[test]
    fn detects_extended_and_iphone_extensions() {
        let cases = ["JPE", ".jfif", "ico", "tga", "qoi", "HEIC", "heif", "hif"];

        for case in cases {
            assert!(
                is_image_ext(case),
                "{case} should be treated as an image extension"
            );
        }
    }

    #[test]
    fn applies_exif_rotation_of_phone_photos() {
        // 왼쪽 절반이 빨강, 오른쪽 절반이 파랑인 64x32를 시계 방향으로 90도 돌려 보라는 표시(6)와 함께 저장한다
        let stored = image::RgbImage::from_fn(64, 32, |x, _| {
            image::Rgb(if x < 32 { [255, 0, 0] } else { [0, 0, 255] })
        });
        let exif = [
            b"II*\0\x08\0\0\0\x01\0".as_slice(),
            b"\x12\x01\x03\0\x01\0\0\0\x06\0\0\0\0\0\0\0",
        ]
        .concat();
        let mut jpeg = Vec::new();
        let mut encoder = image::codecs::jpeg::JpegEncoder::new_with_quality(&mut jpeg, 95);
        image::ImageEncoder::set_exif_metadata(&mut encoder, exif).unwrap();
        stored.write_with_encoder(encoder).unwrap();

        let shown = decode_image(&jpeg, "jpg").unwrap().unwrap();
        assert_eq!(shown.dimensions(), (32, 64));
        let (top, bottom) = (shown.get_pixel(16, 8), shown.get_pixel(16, 56));
        assert!(top[0] > 200 && top[2] < 60, "top should be red: {top:?}");
        assert!(bottom[2] > 200 && bottom[0] < 60, "bottom should be blue: {bottom:?}");
    }

    #[test]
    fn maps_extended_mime_types() {
        assert_eq!(mime_from_ext("jpe"), "image/jpeg");
        assert_eq!(mime_from_ext("jfif"), "image/jpeg");
        assert_eq!(mime_from_ext("ico"), "image/x-icon");
        assert_eq!(mime_from_ext("apng"), "image/png");
        assert_eq!(mime_from_ext("heic"), "image/heic");
        assert_eq!(mime_from_ext("heif"), "image/heif");
    }
}
