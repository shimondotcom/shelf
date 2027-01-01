import AVFoundation
import SwiftUI
import UIKit
import Vision
import VisionKit

enum Photo {
    /// Drawn again, so nothing the phone keeps inside a photo goes along, such as where it was taken.
    /// Barcodes need every pixel: shrink it only when it's just to look at.
    static func jpeg(_ data: Data, longest: CGFloat) -> Data? { UIImage(data: data).flatMap { jpeg($0, longest: longest) } }

    static func jpeg(_ image: UIImage, longest: CGFloat) -> Data? {
        let (w, h) = (image.size.width * image.scale, image.size.height * image.scale)
        guard w > 0, h > 0 else { return nil }
        let part = min(1, longest / max(w, h))
        let size = CGSize(width: (w * part).rounded(), height: (h * part).rounded())
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        return UIGraphicsImageRenderer(size: size, format: format).jpegData(withCompressionQuality: 0.88) { _ in
            image.draw(in: CGRect(origin: .zero, size: size))
        }
    }
}

/// The phone's own camera, for one photo.
struct Camera: UIViewControllerRepresentable {
    static var exists: Bool { UIImagePickerController.isSourceTypeAvailable(.camera) }
    let onPhoto: (UIImage?) -> Void

    func makeUIViewController(context: Context) -> UIImagePickerController {
        let camera = UIImagePickerController()
        camera.sourceType = .camera
        camera.delegate = context.coordinator
        return camera
    }

    func updateUIViewController(_ camera: UIImagePickerController, context: Context) {}
    func makeCoordinator() -> Coordinator { Coordinator(onPhoto: onPhoto) }

    final class Coordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        let onPhoto: (UIImage?) -> Void
        init(onPhoto: @escaping (UIImage?) -> Void) { self.onPhoto = onPhoto }

        func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
            onPhoto(info[.originalImage] as? UIImage)
        }

        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) { onPhoto(nil) }
    }
}

enum ISBN {
    /// The 13 digits of a book's barcode, or nil for any other barcode. Old books have a ten-digit number, typed.
    static func read(_ text: String) -> String? {
        let code = text.uppercased().filter { $0.isNumber || $0 == "X" }
        let digits = code.compactMap { $0 == "X" ? 10 : $0.wholeNumberValue }
        guard digits.count == code.count else { return nil }
        if code.count == 13, code.hasPrefix("978") || code.hasPrefix("979"), !digits.contains(10) {
            return digits.enumerated().reduce(0) { $0 + $1.element * ($1.offset % 2 == 0 ? 1 : 3) } % 10 == 0 ? code : nil
        }
        if code.count == 10, !digits.dropLast().contains(10) {
            return digits.enumerated().reduce(0) { $0 + $1.element * (10 - $1.offset) } % 11 == 0 ? code : nil
        }
        return nil
    }
}

/// Reads the barcode on a book's back as soon as it's in view.
struct BarcodeReader: UIViewControllerRepresentable {
    @MainActor static var exists: Bool { DataScannerViewController.isSupported }
    let onFound: (String) -> Void

    func makeUIViewController(context: Context) -> DataScannerViewController {
        let reader = DataScannerViewController(recognizedDataTypes: [.barcode(symbologies: [.ean13])], qualityLevel: .balanced, isHighlightingEnabled: true)
        reader.delegate = context.coordinator
        return reader
    }

    func updateUIViewController(_ reader: DataScannerViewController, context: Context) {
        if !reader.isScanning { try? reader.startScanning() }
    }

    static func dismantleUIViewController(_ reader: DataScannerViewController, coordinator: Coordinator) { reader.stopScanning() }
    func makeCoordinator() -> Coordinator { Coordinator(onFound: onFound) }

    @MainActor
    final class Coordinator: NSObject, DataScannerViewControllerDelegate {
        let onFound: (String) -> Void
        private var done = false
        init(onFound: @escaping (String) -> Void) { self.onFound = onFound }

        func dataScanner(_ reader: DataScannerViewController, didAdd added: [RecognizedItem], allItems: [RecognizedItem]) {
            for case .barcode(let code) in added {
                guard !done, let isbn = code.payloadStringValue.flatMap(ISBN.read) else { continue }
                done = true
                UINotificationFeedbackGenerator().notificationOccurred(.success)
                onFound(isbn)
            }
        }
    }
}

/// The reader on the whole screen, with a way back. Without the camera's permission it says where to give it.
struct BarcodeScreen: View {
    let onFound: (String) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var allowed: Bool?

    var body: some View {
        NavigationStack {
            Group {
                if allowed == true {
                    BarcodeReader { onFound($0) }.ignoresSafeArea()
                        .overlay(alignment: .bottom) {
                            Text(t("Point the camera at the barcode on the back of the book.")).font(.subheadline.weight(.medium)).foregroundStyle(.white)
                                .multilineTextAlignment(.center).padding(14).background(.black.opacity(0.6), in: .rect(cornerRadius: 14)).padding(24)
                        }
                } else if allowed == false {
                    ContentUnavailableView {
                        Label(t("The camera is off for Shelf"), systemImage: "camera")
                    } actions: {
                        Button(t("Open Settings")) { UIApplication.shared.open(URL(string: UIApplication.openSettingsURLString)!) }.buttonStyle(.borderedProminent)
                    }
                } else { Color.black }
            }
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button(t("Cancel")) { dismiss() } } }
        }
        .task { allowed = await AVCaptureDevice.requestAccess(for: .video) }
    }
}
