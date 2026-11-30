import Foundation
import HealthKit

/// HealthKit, read-only (JS: src/integrations/health.ts): steps, distance, sleep, heart rate and
/// workouts, read on the iPhone when the user asks and handed to JS as raw numbers. One read
/// permission per kind of data, asked the first time that kind is asked about. Nothing is
/// written to Health, kept by Sidekick or sent anywhere.
enum Health {
  private static let store = HKHealthStore()

  static func status() -> String {
    HKHealthStore.isHealthDataAvailable() ? "ok" : "unavailable"
  }

  private static func objectType(_ type: String) -> HKObjectType? {
    switch type {
    case "steps": return HKObjectType.quantityType(forIdentifier: .stepCount)
    case "distance": return HKObjectType.quantityType(forIdentifier: .distanceWalkingRunning)
    case "heart_rate": return HKObjectType.quantityType(forIdentifier: .heartRate)
    case "sleep": return HKObjectType.categoryType(forIdentifier: .sleepAnalysis)
    case "workouts": return HKObjectType.workoutType()
    default: return nil
    }
  }

  /// Whether Apple's permission sheet was already shown for this kind of data. (Apple never
  /// says whether reading was allowed: a refusal reads as "no data".)
  static func allowed(_ type: String, _ done: @escaping (Bool) -> Void) {
    guard HKHealthStore.isHealthDataAvailable(), let t = objectType(type) else { return done(false) }
    store.getRequestStatusForAuthorization(toShare: [], read: [t]) { status, _ in
      done(status == .unnecessary)
    }
  }

  static func request(_ type: String, _ done: @escaping (Bool) -> Void) {
    guard HKHealthStore.isHealthDataAvailable(), let t = objectType(type) else { return done(false) }
    store.requestAuthorization(toShare: nil, read: [t]) { ok, _ in done(ok) }
  }

  private static func ms(_ d: Date) -> Double { (d.timeIntervalSince1970 * 1000).rounded() }

  private static func json(_ o: [String: Any]) -> String {
    guard let data = try? JSONSerialization.data(withJSONObject: o),
      let text = String(data: data, encoding: .utf8)
    else { return "{}" }
    return text
  }

  /// Raw data for [type] between [from] and [to] (ms), as JSON: {days:[…]}, {segments:[…]}
  /// (sleep, as Apple keeps it) or {sessions:[…]} (workouts).
  static func read(_ type: String, _ from: Double, _ to: Double, _ done: @escaping (String) -> Void) {
    let start = Date(timeIntervalSince1970: from / 1000)
    let end = Date(timeIntervalSince1970: to / 1000)
    switch type {
    case "steps":
      days(.stepCount, .cumulativeSum, start, end) { s in
        guard let v = s.sumQuantity()?.doubleValue(for: .count()) else { return [:] }
        return ["steps": v.rounded()]
      } done: { done($0) }
    case "distance":
      days(.distanceWalkingRunning, .cumulativeSum, start, end) { s in
        guard let v = s.sumQuantity()?.doubleValue(for: .meter()) else { return [:] }
        return ["metres": v.rounded()]
      } done: { done($0) }
    case "heart_rate":
      let bpm = HKUnit.count().unitDivided(by: .minute())
      days(.heartRate, [.discreteAverage, .discreteMin, .discreteMax], start, end) { s in
        var o: [String: Any] = [:]
        if let v = s.averageQuantity()?.doubleValue(for: bpm) { o["avg"] = v.rounded() }
        if let v = s.minimumQuantity()?.doubleValue(for: bpm) { o["min"] = v.rounded() }
        if let v = s.maximumQuantity()?.doubleValue(for: bpm) { o["max"] = v.rounded() }
        return o
      } done: { done($0) }
    case "sleep":
      guard let t = HKObjectType.categoryType(forIdentifier: .sleepAnalysis) else { return done("{}") }
      samples(t, start, end) { rows in
        let segments: [[String: Any]] = rows.compactMap { r in
          guard let c = r as? HKCategorySample else { return nil }
          return ["start": ms(c.startDate), "end": ms(c.endDate), "stage": stage(c.value)]
        }
        done(json(["segments": segments]))
      }
    case "workouts":
      samples(HKObjectType.workoutType(), start, end) { rows in
        let sessions: [[String: Any]] = rows.compactMap { r in
          guard let w = r as? HKWorkout else { return nil }
          return ["start": ms(w.startDate), "end": ms(w.endDate), "type": activity(w.workoutActivityType)]
        }
        done(json(["sessions": sessions]))
      }
    default:
      done("{}")
    }
  }

  private static func days(
    _ id: HKQuantityTypeIdentifier,
    _ options: HKStatisticsOptions,
    _ start: Date,
    _ end: Date,
    _ value: @escaping (HKStatistics) -> [String: Any],
    done: @escaping (String) -> Void
  ) {
    guard let t = HKObjectType.quantityType(forIdentifier: id) else { return done("{}") }
    let query = HKStatisticsCollectionQuery(
      quantityType: t,
      quantitySamplePredicate: HKQuery.predicateForSamples(withStart: start, end: end, options: []),
      options: options,
      anchorDate: Calendar.current.startOfDay(for: start),
      intervalComponents: DateComponents(day: 1)
    )
    query.initialResultsHandler = { _, results, _ in
      var out: [[String: Any]] = []
      results?.enumerateStatistics(from: start, to: end) { s, _ in
        var o = value(s)
        if o.isEmpty { return }
        o["at"] = ms(s.startDate)
        out.append(o)
      }
      done(json(["days": out]))
    }
    store.execute(query)
  }

  private static func samples(
    _ type: HKSampleType,
    _ start: Date,
    _ end: Date,
    _ done: @escaping ([HKSample]) -> Void
  ) {
    let query = HKSampleQuery(
      sampleType: type,
      predicate: HKQuery.predicateForSamples(withStart: start, end: end, options: []),
      limit: 2000,
      sortDescriptors: [NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: true)]
    ) { _, rows, _ in
      done(rows ?? [])
    }
    store.execute(query)
  }

  private static func stage(_ value: Int) -> String {
    switch HKCategoryValueSleepAnalysis(rawValue: value) {
    case .inBed: return "in bed"
    case .awake: return "awake"
    case .asleepCore: return "light"
    case .asleepDeep: return "deep"
    case .asleepREM: return "rem"
    default: return "asleep"
    }
  }

  private static func activity(_ type: HKWorkoutActivityType) -> String {
    switch type {
    case .walking: return "walking"
    case .running: return "running"
    case .cycling: return "cycling"
    case .hiking: return "hiking"
    case .swimming: return "swimming"
    case .yoga: return "yoga"
    case .pilates: return "pilates"
    case .traditionalStrengthTraining, .functionalStrengthTraining: return "strength training"
    case .highIntensityIntervalTraining: return "interval training"
    case .rowing: return "rowing"
    case .elliptical: return "elliptical"
    case .soccer: return "football"
    case .tennis: return "tennis"
    case .golf: return "golf"
    default: return "workout"
    }
  }
}
