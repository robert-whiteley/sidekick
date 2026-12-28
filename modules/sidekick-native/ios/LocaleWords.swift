import Foundation

/// The words a language has for today and tomorrow, for the parts of the day and for the units, from
/// the iPhone's own locale data, for src/memory/phone-words.ts. The JavaScript engine gives none of
/// these. Read from the phone; nothing is asked of the network. Android has LocaleWords.kt.
enum LocaleWords {
  /// The shape of LocaleWords in phone-words.ts, as JSON.
  static func json(_ tag: String) -> String? {
    let locale = Locale(identifier: tag)
    let relative = RelativeDateTimeFormatter()
    relative.locale = locale
    relative.dateTimeStyle = .named
    relative.unitsStyle = .full
    relative.formattingContext = .middleOfSentence
    func said(_ n: Int, _ unit: Calendar.Component) -> String {
      var c = DateComponents()
      switch unit {
      case .day: c.day = n
      case .weekOfMonth: c.weekOfMonth = n
      case .month: c.month = n
      default: c.year = n
      }
      return relative.localizedString(from: c)
    }

    // One part of the day for each hour ("in the evening", "du soir", "夜").
    let part = DateFormatter()
    part.locale = locale
    part.timeZone = TimeZone(secondsFromGMT: 0)
    part.dateFormat = "BBBB"
    // 4 January 2026, 00:00 GMT.
    let periods = (0..<24).map {
      part.string(from: Date(timeIntervalSince1970: 1_767_484_800 + Double($0) * 3600))
    }

    var calendar = Calendar(identifier: .gregorian)
    calendar.locale = locale
    func unit(_ u: NSCalendar.Unit, _ seconds: Double) -> [String] {
      let f = DateComponentsFormatter()
      f.calendar = calendar
      f.unitsStyle = .full
      f.allowedUnits = u
      return [1, 2, 5].map { bare(f.string(from: $0 * seconds) ?? "") }
    }

    return text([
      "days": [said(0, .day), said(1, .day), said(2, .day)],
      "past": [
        "day": [said(-1, .day), said(-2, .day)],
        "week": [said(0, .weekOfMonth), said(-1, .weekOfMonth)],
        "month": [said(0, .month), said(-1, .month)],
        "year": [said(0, .year), said(-1, .year)],
      ],
      "nextWeek": said(1, .weekOfMonth),
      "periods": periods,
      "units": [
        "hour": unit(.hour, 3600),
        "minute": unit(.minute, 60),
        "day": unit(.day, 86_400),
        "week": unit(.weekOfMonth, 604_800),
      ],
    ])
  }

  /// The word for one and for several of the units of measure people write, as a JSON list.
  static func measures(_ tag: String) -> String? {
    let f = MeasurementFormatter()
    f.locale = Locale(identifier: tag)
    f.unitOptions = .providedUnit
    f.unitStyle = .long
    let units: [Unit] = [
      UnitLength.kilometers, UnitLength.meters, UnitLength.centimeters, UnitLength.millimeters,
      UnitLength.miles, UnitLength.yards, UnitLength.feet, UnitLength.inches,
      UnitMass.kilograms, UnitMass.grams, UnitMass.milligrams, UnitMass.pounds, UnitMass.ounces,
      UnitVolume.liters, UnitVolume.milliliters, UnitVolume.gallons, UnitVolume.fluidOunces,
      UnitArea.squareMeters, UnitArea.hectares, UnitArea.acres,
      UnitDuration.seconds, UnitDuration.minutes, UnitDuration.hours,
      UnitEnergy.kilocalories, UnitEnergy.kilojoules, UnitEnergy.kilowattHours,
      UnitPower.watts, UnitPower.kilowatts, UnitElectricCharge.milliampereHours,
      UnitInformationStorage.bytes, UnitInformationStorage.kilobytes,
      UnitInformationStorage.megabytes, UnitInformationStorage.gigabytes,
      UnitTemperature.celsius, UnitTemperature.fahrenheit,
    ]
    return text(units.flatMap { u in
      [1.0, 5.0].map { bare(f.string(from: Measurement(value: $0, unit: u))) }
    })
  }

  /// The currencies in use, by ISO code, as a JSON list.
  static func currencies() -> String? { text(Locale.commonISOCurrencyCodes) }

  /// Every country's name in a language, by ISO code, as a JSON object.
  static func countries(_ tag: String) -> String? {
    let locale = Locale(identifier: tag)
    var names: [String: [String]] = [:]
    for code in Locale.isoRegionCodes {
      if let name = locale.localizedString(forRegionCode: code) { names[code] = [name] }
    }
    return text(names)
  }

  /// A number's unit without the number.
  private static func bare(_ s: String) -> String {
    s.replacingOccurrences(of: "\\p{Nd}+", with: "", options: .regularExpression)
      .trimmingCharacters(in: .whitespacesAndNewlines)
  }

  private static func text(_ value: Any) -> String? {
    guard let data = try? JSONSerialization.data(withJSONObject: value) else { return nil }
    return String(data: data, encoding: .utf8)
  }
}
