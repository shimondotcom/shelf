import MapKit
import SwiftUI

/// Apple's map with Shelf's bookcases and neighborhoods on it. It's MapKit's own view rather than SwiftUI's,
/// which can't gather hundreds of pins into groups.
struct ShelfMap: UIViewRepresentable {
    var bookcases: [Bookcase]
    var neighborhoods: [Neighborhood]
    var picked: Spot?
    var move: Move?
    var showsMe: Bool
    /// What lies over the map, so that what matters stays in view.
    var cover: UIEdgeInsets
    var onPick: (Spot) -> Void
    var onLook: (CLLocationCoordinate2D, _ byHand: Bool) -> Void

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIView(context: Context) -> MKMapView {
        let map = MKMapView()
        let style = MKStandardMapConfiguration(elevationStyle: .flat, emphasisStyle: .muted)
        style.pointOfInterestFilter = .excludingAll
        map.preferredConfiguration = style
        map.isPitchEnabled = false
        map.isRotateEnabled = false
        map.showsCompass = false
        map.delegate = context.coordinator
        map.register(StreetPin.self, forAnnotationViewWithReuseIdentifier: StreetPin.id)
        map.register(StreetGroup.self, forAnnotationViewWithReuseIdentifier: MKMapViewDefaultClusterAnnotationViewReuseIdentifier)
        map.register(HomeSign.self, forAnnotationViewWithReuseIdentifier: HomeSign.id)
        let tap = UITapGestureRecognizer(target: context.coordinator, action: #selector(Coordinator.tapped))
        tap.delegate = context.coordinator
        map.addGestureRecognizer(tap)
        return map
    }

    func updateUIView(_ map: MKMapView, context: Context) {
        context.coordinator.update(map, to: self)
    }

    @MainActor
    final class Coordinator: NSObject, MKMapViewDelegate, UIGestureRecognizerDelegate {
        private var parent: ShelfMap
        private var moved: UUID?
        private var byHand = false
        private var cover: UIEdgeInsets?
        private var marked: Spot?

        init(_ parent: ShelfMap) { self.parent = parent }

        func update(_ map: MKMapView, to new: ShelfMap) {
            parent = new
            map.showsUserLocation = new.showsMe
            // The map adds the clock and the tabs to this by itself, so it can't be compared with what it says.
            if cover != new.cover { cover = new.cover; map.layoutMargins = new.cover }

            let street = map.annotations.compactMap { $0 as? StreetPoint }
            if street.map(\.bookcase) != new.bookcases {
                let now = Set(new.bookcases)
                let kept = Set(street.map(\.bookcase)).intersection(now)
                map.removeAnnotations(street.filter { !kept.contains($0.bookcase) })
                let added = new.bookcases.filter { !kept.contains($0) }
                if !added.isEmpty { map.addAnnotations(added.map(StreetPoint.init)) }
            }

            let homes = map.annotations.compactMap { $0 as? HomePoint }
            if Set(homes.map(\.area)) != Set(new.neighborhoods) {
                map.removeAnnotations(homes)
                map.removeOverlays(map.overlays)
                map.addOverlays(new.neighborhoods.map(HomeArea.make))
                map.addAnnotations(new.neighborhoods.map(HomePoint.init))
            }

            if marked != new.picked { marked = new.picked; mark(map) }

            if let move = new.move, move.id != moved, map.bounds.width > 0 {
                let first = moved == nil
                moved = move.id
                go(map, move.to, animated: !first)
            }
        }

        /// Shows which pin is open, also when it was opened from a card or the search.
        private func mark(_ map: MKMapView) {
            let pin = map.annotations.first { ($0 as? StreetPoint).map { marked == .street($0.bookcase) } ?? false }
            for other in map.selectedAnnotations where other !== pin { map.deselectAnnotation(other, animated: true) }
            if let pin, !map.selectedAnnotations.contains(where: { $0 === pin }) { map.selectAnnotation(pin, animated: true) }
        }

        private func go(_ map: MKMapView, _ to: Move.To, animated: Bool) {
            let rect: MKMapRect
            switch to {
            case .region(let region):
                let center = CLLocationCoordinate2D(latitude: region.center.lat, longitude: region.center.lng)
                let size = region.meters * MKMapPointsPerMeterAtLatitude(center.latitude)
                let middle = MKMapPoint(center)
                rect = MKMapRect(x: middle.x - size / 2, y: middle.y - size / 2, width: size, height: size)
            case .all(let points):
                guard !points.isEmpty else { return }
                let found = points.map { MKMapPoint(CLLocationCoordinate2D(latitude: $0.lat, longitude: $0.lng)) }
                let around = found.reduce(MKMapRect.null) { $0.union(MKMapRect(origin: $1, size: .init(width: 0, height: 0))) }
                let least = 800 * MKMapPointsPerMeterAtLatitude(points[0].lat)
                rect = around.insetBy(dx: min(0, (around.width - least) / 2), dy: min(0, (around.height - least) / 2))
            }
            map.setVisibleMapRect(rect, edgePadding: .init(top: 28, left: 28, bottom: 28, right: 28), animated: animated)
        }

        // MARK: Drawing

        func mapView(_ map: MKMapView, viewFor annotation: MKAnnotation) -> MKAnnotationView? {
            switch annotation {
            case is StreetPoint: map.dequeueReusableAnnotationView(withIdentifier: StreetPin.id, for: annotation)
            case is HomePoint: map.dequeueReusableAnnotationView(withIdentifier: HomeSign.id, for: annotation)
            default: nil // groups, and the blue dot
            }
        }

        func mapView(_ map: MKMapView, rendererFor overlay: MKOverlay) -> MKOverlayRenderer {
            guard let area = overlay as? HomeArea else { return MKOverlayRenderer(overlay: overlay) }
            let drawn = MKPolygonRenderer(polygon: area)
            // Dashed and without a dot, so it can't look like the exact spot of a home.
            drawn.fillColor = UIColor.homeGreen.withAlphaComponent(0.16)
            drawn.strokeColor = .homeGreen
            drawn.lineWidth = 2
            drawn.lineDashPattern = [6, 5]
            return drawn
        }

        // MARK: Touching

        func mapView(_ map: MKMapView, didSelect annotation: MKAnnotation) {
            switch annotation {
            case let point as StreetPoint:
                if parent.picked != .street(point.bookcase) { parent.onPick(.street(point.bookcase)) }
            case let point as HomePoint:
                map.deselectAnnotation(point, animated: false)
                parent.onPick(.home(point.area))
            case let group as MKClusterAnnotation:
                map.deselectAnnotation(group, animated: false)
                go(map, .all(group.memberAnnotations.map { .init(lat: $0.coordinate.latitude, lng: $0.coordinate.longitude) }), animated: true)
            default: break
            }
        }

        /// A tap anywhere inside a neighborhood opens it, unless it was on a pin.
        @objc func tapped(_ tap: UITapGestureRecognizer) {
            guard let map = tap.view as? MKMapView else { return }
            let spot = tap.location(in: map)
            var view = map.hitTest(spot, with: nil)
            while let current = view, current !== map {
                if current is MKAnnotationView { return }
                view = current.superview
            }
            let point = MKMapPoint(map.convert(spot, toCoordinateFrom: map))
            for case let area as HomeArea in map.overlays {
                guard let drawn = map.renderer(for: area) as? MKPolygonRenderer, let path = drawn.path else { continue }
                if path.contains(drawn.point(for: point)), let home = area.area { parent.onPick(.home(home)); return }
            }
        }

        func gestureRecognizer(_ gesture: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool { true }

        func mapView(_ map: MKMapView, regionWillChangeAnimated animated: Bool) {
            byHand = map.subviews.first?.gestureRecognizers?.contains { [.began, .ended, .changed].contains($0.state) } ?? false
        }

        func mapView(_ map: MKMapView, regionDidChangeAnimated animated: Bool) {
            let center = map.centerCoordinate, byHand = byHand
            if marked != nil { mark(map) } // it may have been in a group, or out of view, until now
            // Not while SwiftUI is still drawing.
            Task { @MainActor in parent.onLook(center, byHand) }
        }
    }
}

final class StreetPoint: NSObject, MKAnnotation {
    let bookcase: Bookcase
    init(_ bookcase: Bookcase) { self.bookcase = bookcase }
    var coordinate: CLLocationCoordinate2D { bookcase.coordinate }
    var title: String? { bookcase.title }
}

final class HomePoint: NSObject, MKAnnotation {
    let area: Neighborhood
    let coordinate: CLLocationCoordinate2D
    init(_ area: Neighborhood) { self.area = area; coordinate = area.middle }
    var title: String? { [area.title, area.label, tn(area.books, "{count} book", "{count} books")].joined(separator: ", ") }
}

final class HomeArea: MKPolygon {
    var area: Neighborhood?

    static func make(_ area: Neighborhood) -> HomeArea {
        let line = area.outline
        let made = HomeArea(coordinates: line, count: line.count)
        made.area = area
        return made
    }
}

/// A marigold dot with an open book in it.
final class StreetPin: MKAnnotationView {
    static let id = "street"

    override init(annotation: MKAnnotation?, reuseIdentifier: String?) {
        super.init(annotation: annotation, reuseIdentifier: reuseIdentifier)
        collisionMode = .circle
        draw()
    }

    required init?(coder: NSCoder) { fatalError("not used") }

    override var annotation: MKAnnotation? { didSet { clusteringIdentifier = "street"; displayPriority = .defaultHigh } }

    override func setSelected(_ selected: Bool, animated: Bool) {
        super.setSelected(selected, animated: animated)
        draw()
    }

    private func draw() {
        zPriority = isSelected ? .max : .defaultUnselected
        image = dot(isSelected ? 40 : 30, isSelected ? .clay : .marigold) { box in
            let book = UIImage(systemName: "book.fill", withConfiguration: UIImage.SymbolConfiguration(pointSize: box.width * 0.4, weight: .semibold))?
                .withTintColor(.white, renderingMode: .alwaysOriginal)
            if let book { book.draw(at: CGPoint(x: box.midX - book.size.width / 2, y: box.midY - book.size.height / 2)) }
        }
    }
}

/// Several bookcases close together: how many.
final class StreetGroup: MKAnnotationView {
    override init(annotation: MKAnnotation?, reuseIdentifier: String?) {
        super.init(annotation: annotation, reuseIdentifier: reuseIdentifier)
        collisionMode = .circle
        displayPriority = .defaultHigh
    }

    required init?(coder: NSCoder) { fatalError("not used") }

    override func prepareForDisplay() {
        super.prepareForDisplay()
        guard let group = annotation as? MKClusterAnnotation else { return }
        let count = group.memberAnnotations.count
        accessibilityLabel = tn(count, "{count} street bookcase", "{count} street bookcases")
        image = dot(count < 10 ? 34 : count < 50 ? 42 : 52, .marigold) { box in
            let text = NSAttributedString(string: count.formatted(), attributes: [
                .font: UIFont.systemFont(ofSize: 14, weight: .bold), .foregroundColor: UIColor(hex: 0x3a2606),
            ])
            let size = text.size()
            text.draw(at: CGPoint(x: box.midX - size.width / 2, y: box.midY - size.height / 2))
        }
    }
}

private func dot(_ size: CGFloat, _ color: UIColor, _ inside: (CGRect) -> Void) -> UIImage {
    UIGraphicsImageRenderer(size: CGSize(width: size, height: size)).image { _ in
        let box = CGRect(x: 0, y: 0, width: size, height: size)
        UIColor.white.setFill()
        UIBezierPath(ovalIn: box).fill()
        color.setFill()
        UIBezierPath(ovalIn: box.insetBy(dx: 2.5, dy: 2.5)).fill()
        inside(box)
    }
}

/// How many books a whole neighborhood lends. Without a pin, which would look like someone's home.
final class HomeSign: MKAnnotationView {
    static let id = "home"
    private let label = UILabel()

    override init(annotation: MKAnnotation?, reuseIdentifier: String?) {
        super.init(annotation: annotation, reuseIdentifier: reuseIdentifier)
        label.font = .systemFont(ofSize: 14, weight: .semibold)
        label.textColor = UIColor(hex: 0xfbf4e4)
        label.textAlignment = .center
        label.backgroundColor = .deepGreen
        label.layer.borderColor = UIColor.white.cgColor
        label.layer.borderWidth = 2
        label.layer.masksToBounds = true
        addSubview(label)
        layer.shadowOpacity = 0.25
        layer.shadowRadius = 4
        layer.shadowOffset = CGSize(width: 0, height: 2)
        isAccessibilityElement = true
        accessibilityTraits = .button
    }

    required init?(coder: NSCoder) { fatalError("not used") }

    override func prepareForDisplay() {
        super.prepareForDisplay()
        guard let point = annotation as? HomePoint else { return }
        label.text = tn(point.area.books, "{count} book", "{count} books")
        let size = CGSize(width: label.intrinsicContentSize.width + 24, height: 32)
        bounds = CGRect(origin: .zero, size: size)
        label.frame = bounds
        label.layer.cornerRadius = 16
        layer.shadowPath = UIBezierPath(roundedRect: bounds, cornerRadius: 16).cgPath
        accessibilityLabel = point.title
        displayPriority = .required
        zPriority = .defaultSelected
    }
}
