import SwiftUI
import UIKit

// Shelf's colors, the same as on the website (src/index.css).
extension UIColor {
    convenience init(hex: UInt32) {
        self.init(red: CGFloat(hex >> 16 & 0xff) / 255, green: CGFloat(hex >> 8 & 0xff) / 255, blue: CGFloat(hex & 0xff) / 255, alpha: 1)
    }

    static func adaptive(_ light: UInt32, _ dark: UInt32) -> UIColor {
        UIColor { $0.userInterfaceStyle == .dark ? UIColor(hex: dark) : UIColor(hex: light) }
    }

    static let libraryGreen = adaptive(0x1f4c38, 0x6fba8f)
    static let deepGreen = UIColor(hex: 0x1f4c38) // the same in the dark
    static let homeGreen = UIColor(hex: 0x2f8f5b)
    static let marigold = UIColor(hex: 0xe3a33b)
    static let clay = UIColor(hex: 0xb4502f)
}

extension Color {
    static let libraryGreen = Color(uiColor: .libraryGreen)
    static let deepGreen = Color(uiColor: .deepGreen)
    static let homeGreen = Color(uiColor: .homeGreen)
    static let marigold = Color(uiColor: .marigold)
    static let paper = Color(uiColor: .adaptive(0xf8f4ed, 0x0f1412))
    static let card = Color(uiColor: .adaptive(0xfefdfb, 0x161d1a))
    static let wall = Color(uiColor: .adaptive(0xf3e9d6, 0x1d1812)) // behind the books on a shelf
    static let cream = Color(uiColor: UIColor(hex: 0xfbf4e4))
}

extension Font {
    static let shelfTitle = Font.system(.title2, design: .serif).weight(.medium)
    static let shelfHeadline = Font.system(.headline, design: .serif).weight(.medium)
}
