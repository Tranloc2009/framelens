import type {
  AnnotationStatus,
  ContentSegmentLabel,
  DatasetSplit,
  FailureCategory,
  HookTechniqueLabel,
  Language,
  MarkerEventType,
  ModelLifecycleStatus,
  MotionClassLabel,
  NavSection,
  TrainingJobStatus,
  VideoCategory,
} from '../types/lab';

export interface Translations {
  appName: string;
  appSubtitle: string;
  nav: Record<NavSection, string>;
  worker: {
    offlineLabel: string;
    onlineLabel: string;
    checkingLabel: string;
    disconnectedBannerTitle: string;
    disconnectedBannerBody: string;
    testConnection: string;
    downloadBundle: string;
    localhostOnlyNote: string;
  };
  common: {
    searchPlaceholder: string;
    all: string;
    cancel: string;
    save: string;
    delete: string;
    export: string;
    import: string;
    close: string;
    notes: string;
    createdAt: string;
    updatedAt: string;
    notVerified: string;
    verified: string;
    noData: string;
    actions: string;
    openInStudio: string;
    resetFilters: string;
    confirm: string;
    copy: string;
    copied: string;
  };
  categories: Record<VideoCategory, string>;
  annotationStatuses: Record<AnnotationStatus, string>;
  splits: Record<DatasetSplit, string>;
  markerTypes: Record<MarkerEventType, string>;
  segmentLabels: Record<ContentSegmentLabel, string>;
  hookTechniques: Record<HookTechniqueLabel, string>;
  motionClasses: Record<MotionClassLabel, string>;
  jobStatuses: Record<TrainingJobStatus, string>;
  failureCategories: Record<FailureCategory, string>;
  modelStatuses: Record<ModelLifecycleStatus, string>;
  overview: {
    title: string;
    subtitle: string;
    totalVideos: string;
    labeledVideos: string;
    verifiedVideos: string;
    registeredModels: string;
    currentEngine: string;
    trainingJobs: string;
    latestBenchmark: string;
    commonFailures: string;
    hardwareTelemetry: string;
    hardwareUnavailable: string;
    emptyTitle: string;
    emptyBody: string;
    importFirstVideo: string;
    importDatasetFile: string;
    openWorkerSetup: string;
    roadmapTitle: string;
  };
  dataset: {
    title: string;
    subtitle: string;
    importVideos: string;
    importBundle: string;
    exportJson: string;
    exportCsv: string;
    exportZip: string;
    duplicateWarning: string;
    leakageWarning: string;
    privacyNotice: string;
    emptyTitle: string;
    emptyBody: string;
    editMetadata: string;
    videoId: string;
    resolution: string;
    duration: string;
    fps: string;
    category: string;
    status: string;
    source: string;
    license: string;
    split: string;
    sourceGroup: string;
    annotateAction: string;
    noLocalVideo: string;
  };
  annotation: {
    title: string;
    selectVideoPrompt: string;
    selectVideoBody: string;
    goToDataset: string;
    addMarker: string;
    addSegment: string;
    splitShot: string;
    mergeShots: string;
    prevFrame: string;
    nextFrame: string;
    undo: string;
    redo: string;
    autosaved: string;
    saving: string;
    markVerified: string;
    verifiedBadge: string;
    humanLabel: string;
    predictedLabel: string;
    baselineTrack: string;
    modelTrack: string;
    humanTrack: string;
    segmentsTrack: string;
    inspectorTitle: string;
    shortcutsTitle: string;
    exportAnnotations: string;
    uncertainFlag: string;
    noVideoBlobNotice: string;
    reattachVideo: string;
    zoomTimeline: string;
  };
  training: {
    title: string;
    subtitle: string;
    newJobTitle: string;
    startJob: string;
    cancelJob: string;
    workerRequiredError: string;
    noFakeTrainingNotice: string;
    targetTask: string;
    architecture: string;
    datasetVersion: string;
    features: string;
    randomSeed: string;
    device: string;
    outputDir: string;
    batchSize: string;
    epochs: string;
    learningRate: string;
    toleranceMs: string;
    thresholdTuning: string;
    jobsListTitle: string;
    noJobsTitle: string;
    noJobsBody: string;
    p2GateNotice: string;
    cutNetPriority: string;
    liveLogs: string;
  };
  evaluation: {
    title: string;
    subtitle: string;
    importPredictionJson: string;
    runBaselineWorker: string;
    exportReportJson: string;
    exportReportCsv: string;
    toleranceLabel: string;
    baselineSelect: string;
    candidateSelect: string;
    precision: string;
    recall: string;
    f1Score: string;
    falsePositives: string;
    falseNegatives: string;
    timestampError: string;
    inferenceTime: string;
    ramUsage: string;
    modelSize: string;
    confusionMatrix: string;
    errorExplorer: string;
    groundTruth: string;
    baselinePred: string;
    candidatePred: string;
    leakageAuditTitle: string;
    leakageClean: string;
    emptyTitle: string;
    emptyBody: string;
    logAsFailure: string;
  };
  failures: {
    title: string;
    subtitle: string;
    addFailure: string;
    queuedCount: string;
    queueForNextDataset: string;
    queuedLabel: string;
    groundTruthImmutable: string;
    emptyTitle: string;
    emptyBody: string;
    predicted: string;
    groundTruth: string;
    timecode: string;
    evidence: string;
  };
  registry: {
    title: string;
    subtitle: string;
    importManifest: string;
    compareVersions: string;
    rollback: string;
    noAutoProdNotice: string;
    exportManifest: string;
    exportIntegration: string;
    onnxParity: string;
    emptyTitle: string;
    emptyBody: string;
    version: string;
    datasetVersion: string;
    size: string;
    license: string;
    status: string;
    dependencies: string;
  };
  settings: {
    title: string;
    subtitle: string;
    languageLabel: string;
    workerSection: string;
    workerUrlLabel: string;
    workerTokenLabel: string;
    workerTokenHint: string;
    securitySection: string;
    hardwareProfile: string;
    workerFilesSection: string;
    storageSection: string;
    exportFullBackup: string;
    importFullBackup: string;
    clearAllData: string;
    clearConfirmText: string;
  };
}

export const TRANSLATIONS: Record<Language, Translations> = {
  vi: {
    appName: 'FrameLens Training Lab',
    appSubtitle: 'Phòng nghiên cứu trí tuệ video ngắn 1.0',
    nav: {
      overview: 'Tổng quan nghiên cứu',
      dataset: 'Quản lý Dataset',
      annotation: 'Annotation Studio',
      training: 'Trung tâm Training',
      evaluation: 'Phòng Đánh giá',
      registry: 'Kho Mô hình',
      failures: 'Phân tích Lỗi',
      settings: 'Cài đặt & Worker',
    },
    worker: {
      offlineLabel: 'Offline · Worker Disconnected',
      onlineLabel: 'Online · Local Worker Connected',
      checkingLabel: 'Đang kiểm tra Worker...',
      disconnectedBannerTitle: 'Offline · Worker Disconnected',
      disconnectedBannerBody:
        'Local Training Worker chưa kết nối (mặc định 127.0.0.1:8765). Bạn vẫn có thể quản lý dataset, gắn nhãn chính xác từng khung hình, và nhập/xuất JSON, CSV hoặc ZIP cục bộ. Không có mô phỏng training giả.',
      testConnection: 'Kiểm tra kết nối',
      downloadBundle: 'Tải gói Local Worker (.zip)',
      localhostOnlyNote: 'Worker mặc định chỉ bind localhost (127.0.0.1), không mở cổng ra Internet.',
    },
    common: {
      searchPlaceholder: 'Tìm theo ID, tên file, nguồn hoặc ghi chú...',
      all: 'Tất cả',
      cancel: 'Hủy',
      save: 'Lưu thay đổi',
      delete: 'Xóa',
      export: 'Xuất',
      import: 'Nhập',
      close: 'Đóng',
      notes: 'Ghi chú',
      createdAt: 'Ngày tạo',
      updatedAt: 'Cập nhật',
      notVerified: 'NOT VERIFIED',
      verified: 'Đã xác minh',
      noData: 'Chưa có dữ liệu',
      actions: 'Thao tác',
      openInStudio: 'Mở tại mốc thời gian',
      resetFilters: 'Đặt lại bộ lọc',
      confirm: 'Xác nhận',
      copy: 'Sao chép',
      copied: 'Đã sao chép',
    },
    categories: {
      ugc_product_ads: 'UGC Product Ads',
      talking_head: 'Talking Head',
      cinematic: 'Cinematic',
      affiliate: 'Affiliate',
      educational: 'Educational',
      lifestyle: 'Lifestyle',
      product_demo: 'Product Demonstration',
      motion_graphics: 'Motion Graphics',
      ai_generated: 'AI-generated Video',
      mixed_media: 'Mixed Media',
    },
    annotationStatuses: {
      unlabeled: 'Chưa gắn nhãn',
      in_progress: 'Đang gắn nhãn',
      labeled: 'Đã gắn nhãn',
      verified: 'Đã xác minh',
    },
    splits: {
      train: 'Train',
      val: 'Validation',
      test: 'Test',
      unassigned: 'Chưa chia tập',
    },
    markerTypes: {
      hard_cut: 'Hard cut',
      fade: 'Fade',
      dissolve: 'Dissolve',
      transition: 'Transition',
      camera_movement: 'Camera movement',
      object_movement: 'Object movement',
      text_overlay: 'Text overlay',
      subtitle: 'Subtitle',
      audio_event: 'Audio event',
    },
    segmentLabels: {
      hook: 'Hook',
      introduction: 'Introduction',
      product_demo: 'Product demonstration',
      problem: 'Problem',
      solution: 'Solution',
      benefit: 'Benefit',
      body: 'Body',
      cta: 'CTA',
      outro: 'Outro',
      unknown: 'Unknown',
      uncertain: 'Uncertain',
    },
    hookTechniques: {
      text_first: 'Text-first hook',
      motion_first: 'Motion-first hook',
      product_first: 'Product-first hook',
      question: 'Question hook',
      problem: 'Problem hook',
      benefit_statement: 'Benefit statement',
      visual_demo: 'Visual demonstration',
      unknown: 'Unknown',
    },
    motionClasses: {
      static: 'Static shot',
      pan: 'Pan',
      tilt: 'Tilt',
      zoom: 'Zoom',
      tracking: 'Tracking',
      handheld: 'Handheld',
      object_movement: 'Object movement',
      camera_shake: 'Camera shake',
      transition: 'Transition',
      unknown: 'Unknown',
    },
    jobStatuses: {
      queued: 'Queued',
      preparing_dataset: 'Preparing dataset',
      training: 'Training',
      validating: 'Validating',
      evaluating: 'Evaluating',
      completed: 'Completed',
      failed: 'Failed',
      cancelled: 'Cancelled',
    },
    failureCategories: {
      false_cut_camera_motion: 'False cut do camera movement',
      false_cut_lighting: 'False cut do ánh sáng thay đổi',
      missed_cut: 'Missed cut',
      wrong_scene_class: 'Sai phân loại cảnh',
      wrong_ocr: 'Sai OCR',
      wrong_transition: 'Sai nhận diện chuyển cảnh',
      wrong_hook_class: 'Sai phân loại hook',
      timestamp_error: 'Lỗi timestamp',
    },
    modelStatuses: {
      experimental: 'Experimental',
      candidate: 'Candidate',
      validated: 'Validated',
      approved: 'Approved',
      rejected: 'Rejected',
      archived: 'Archived',
    },
    overview: {
      title: 'Tổng quan nghiên cứu',
      subtitle: 'Số liệu thực tế từ IndexedDB cục bộ và Local Training Worker — không hardcode chỉ số.',
      totalVideos: 'Tổng số video',
      labeledVideos: 'Đã gắn nhãn',
      verifiedVideos: 'Đã xác minh',
      registeredModels: 'Số mô hình',
      currentEngine: 'Phiên bản engine baseline',
      trainingJobs: 'Training jobs',
      latestBenchmark: 'Benchmark mới nhất',
      commonFailures: 'Lỗi thường gặp',
      hardwareTelemetry: 'Tài nguyên phần cứng Local Worker',
      hardwareUnavailable: 'Chưa có dữ liệu CPU / GPU / RAM vì Local Worker chưa kết nối.',
      emptyTitle: 'Bắt đầu nghiên cứu với Dataset thật đầu tiên',
      emptyBody:
        'Phòng nghiên cứu hiện chưa có video hoặc benchmark nào. Hãy nhập các video ngắn 5–90s (ưu tiên khung dọc 9:16) có quyền sử dụng hợp lệ, hoặc nhập gói Dataset/Benchmark JSON, CSV, ZIP.',
      importFirstVideo: 'Nhập video đầu tiên',
      importDatasetFile: 'Nhập JSON / CSV / ZIP',
      openWorkerSetup: 'Cấu hình Local Worker',
      roadmapTitle: 'Lộ trình triển khai khoa học (P0 → P1 → P2)',
    },
    dataset: {
      title: 'Quản lý Dataset',
      subtitle: 'Nhập video thực tế, kiểm tra trùng lặp SHA-256, chia tập chống rò rỉ dữ liệu và quản lý bản quyền.',
      importVideos: 'Nhập video (.mp4, .webm, .mov)',
      importBundle: 'Nhập JSON / CSV / ZIP',
      exportJson: 'Xuất JSON',
      exportCsv: 'Xuất CSV',
      exportZip: 'Xuất ZIP',
      duplicateWarning: 'Phát hiện video trùng lặp SHA-256 trong dataset',
      leakageWarning: 'Cảnh báo rò rỉ dữ liệu: cùng nhóm nguồn hoặc hash xuất hiện ở nhiều tập split',
      privacyNotice:
        'Chỉ nhập video có quyền sử dụng hợp lệ. Không thu thập tự động từ TikTok/YouTube và không dùng video riêng tư của khách hàng.',
      emptyTitle: 'Chưa có video nào trong Dataset',
      emptyBody:
        'Tải lên video từ máy tính (lưu cục bộ trong IndexedDB, không gửi ra ngoài) hoặc nhập file JSON/CSV/ZIP đã xuất trước đó.',
      editMetadata: 'Chỉnh sửa metadata',
      videoId: 'Video ID',
      resolution: 'Độ phân giải',
      duration: 'Thời lượng',
      fps: 'FPS',
      category: 'Nhóm nội dung',
      status: 'Trạng thái nhãn',
      source: 'Nguồn',
      license: 'Giấy phép',
      split: 'Dataset split',
      sourceGroup: 'Nhóm video gốc (chống rò rỉ)',
      annotateAction: 'Gắn nhãn',
      noLocalVideo: 'Chỉ có metadata (chưa đính kèm file video cục bộ)',
    },
    annotation: {
      title: 'Annotation Studio',
      selectVideoPrompt: 'Chọn một video từ Dataset để bắt đầu gắn nhãn',
      selectVideoBody:
        'Gắn nhãn điểm cắt cảnh chính xác từng khung hình, phân đoạn nội dung và đối chiếu trực tiếp với dự đoán của baseline rea-video.',
      goToDataset: 'Mở Quản lý Dataset',
      addMarker: 'Thêm marker',
      addSegment: 'Thêm phân đoạn',
      splitShot: 'Tách đoạn tại playhead',
      mergeShots: 'Gộp với đoạn kế tiếp',
      prevFrame: 'Frame trước',
      nextFrame: 'Frame kế tiếp',
      undo: 'Hoàn tác',
      redo: 'Làm lại',
      autosaved: 'Đã tự động lưu vào IndexedDB',
      saving: 'Đang lưu...',
      markVerified: 'Xác nhận Ground Truth',
      verifiedBadge: 'Ground Truth đã xác minh',
      humanLabel: 'Nhãn con người',
      predictedLabel: 'Dự đoán thuật toán',
      baselineTrack: 'Baseline (rea-video)',
      modelTrack: 'Model Prediction',
      humanTrack: 'Human Event Markers',
      segmentsTrack: 'Content Segments',
      inspectorTitle: 'Thanh thuộc tính',
      shortcutsTitle: 'Phím tắt',
      exportAnnotations: 'Xuất Annotations',
      uncertainFlag: 'Đánh dấu Uncertain',
      noVideoBlobNotice:
        'Video này được nhập từ metadata JSON/CSV nên chưa có luồng media cục bộ. Bạn vẫn có thể scrub timeline theo thời lượng hoặc đính kèm lại file video gốc.',
      reattachVideo: 'Đính kèm file video gốc',
      zoomTimeline: 'Thu phóng Timeline',
    },
    training: {
      title: 'Trung tâm Training',
      subtitle: 'Điều phối huấn luyện thực tế trên Local Training Worker (Windows: i5-12400F / RTX 3050 6GB / 16GB RAM).',
      newJobTitle: 'Cấu hình Training Job mới',
      startJob: 'Gửi Job tới Local Worker',
      cancelJob: 'Hủy Job',
      workerRequiredError:
        'Không thể khởi chạy training khi Local Training Worker đang Offline. Hãy khởi chạy start-worker.bat trên máy Windows và kết nối lại.',
      noFakeTrainingNotice:
        'Hệ thống tuyệt đối không dùng timer để giả lập quá trình training. Mọi log, loss và metric đều đọc trực tiếp từ FastAPI Local Worker.',
      targetTask: 'Bài toán mục tiêu',
      architecture: 'Kiến trúc mô hình',
      datasetVersion: 'Phiên bản Dataset',
      features: 'Đặc trưng trích xuất (OpenCV / NumPy)',
      randomSeed: 'Random Seed',
      device: 'Thiết bị thực thi',
      outputDir: 'Thư mục xuất (trong workspace worker)',
      batchSize: 'Batch Size',
      epochs: 'Epochs',
      learningRate: 'Learning Rate',
      toleranceMs: 'Sai số mốc thời gian cho phép (ms)',
      thresholdTuning: 'Bật Threshold Tuning trên tập Validation',
      jobsListTitle: 'Danh sách Training Jobs',
      noJobsTitle: 'Chưa có Training Job nào',
      noJobsBody: 'Kết nối Local Training Worker để chạy trích xuất đặc trưng và huấn luyện Model 01 — FrameLens CutNet.',
      p2GateNotice:
        'P2 Research Gate: Chỉ cho phép huấn luyện khi dataset đã có đủ mẫu được con người xác minh (tối thiểu 20 phân đoạn hợp lệ).',
      cutNetPriority: 'Ưu tiên P1 — Model 01: FrameLens CutNet (ML nhẹ, tối ưu CPU)',
      liveLogs: 'Worker Logs',
    },
    evaluation: {
      title: 'Phòng Đánh giá (Evaluation Lab)',
      subtitle: 'Đo lường Precision, Recall, F1, sai số timestamp và so sánh trực tiếp baseline rea-video với mô hình mới.',
      importPredictionJson: 'Nhập kết quả dự đoán (JSON)',
      runBaselineWorker: 'Chạy baseline rea-video (Worker)',
      exportReportJson: 'Xuất báo cáo JSON',
      exportReportCsv: 'Xuất báo cáo CSV',
      toleranceLabel: 'Ngưỡng sai số timestamp (±ms)',
      baselineSelect: 'Baseline Engine',
      candidateSelect: 'Mô hình so sánh',
      precision: 'Precision',
      recall: 'Recall',
      f1Score: 'F1 Score',
      falsePositives: 'False Positives',
      falseNegatives: 'False Negatives',
      timestampError: 'Sai số Timestamp (Mean / P95)',
      inferenceTime: 'Thời gian suy luận',
      ramUsage: 'Tiêu thụ RAM',
      modelSize: 'Kích thước mô hình',
      confusionMatrix: 'Confusion Matrix (Phân loại đoạn / cảnh)',
      errorExplorer: 'Danh sách điểm dự đoán sai (FP / FN)',
      groundTruth: 'Ground Truth',
      baselinePred: 'Dự đoán Baseline (rea-video)',
      candidatePred: 'Dự đoán Model mới',
      leakageAuditTitle: 'Kiểm tra rò rỉ dữ liệu Train / Validation / Test',
      leakageClean: 'Không phát hiện rò rỉ giữa các tập Train / Validation / Test.',
      emptyTitle: 'Chưa có lượt đánh giá nào',
      emptyBody:
        'Chạy baseline rea-video qua Local Worker hoặc nhập file kết quả benchmark JSON để tính toán Precision, Recall, F1 và đối chiếu với Ground Truth.',
      logAsFailure: 'Ghi nhận vào Failure Analysis',
    },
    failures: {
      title: 'Phân tích Lỗi (Failure Analysis)',
      subtitle: 'Phân loại lỗi phân tích có bằng chứng video + timecode. Không bao giờ tự động ghi đè Ground Truth.',
      addFailure: 'Ghi nhận lỗi mới',
      queuedCount: 'Đã đưa vào danh sách kiểm tra phiên bản tới',
      queueForNextDataset: 'Đưa vào tập huấn luyện / kiểm tra tiếp theo',
      queuedLabel: 'Đã xếp hàng cho phiên bản tới',
      groundTruthImmutable: 'Quy tắc an toàn: Dự đoán của mô hình không bao giờ ghi đè nhãn Ground Truth do con người xác nhận.',
      emptyTitle: 'Chưa có hồ sơ lỗi nào được ghi nhận',
      emptyBody:
        'Tạo hồ sơ lỗi từ Phòng Đánh giá khi gặp False Positive / False Negative, hoặc tự ghi nhận thủ công để phân tích nguyên nhân gốc rễ.',
      predicted: 'Dự đoán',
      groundTruth: 'Ground Truth',
      timecode: 'Mốc thời gian',
      evidence: 'Bằng chứng video',
    },
    registry: {
      title: 'Kho Mô hình (Model Registry)',
      subtitle: 'Quản lý phiên bản, manifest, độ sai lệch ONNX, so sánh và rollback có kiểm soát. Không tự động đẩy lên production.',
      importManifest: 'Đăng ký / Nhập Model Manifest (JSON)',
      compareVersions: 'So sánh 2 phiên bản',
      rollback: 'Rollback về phiên bản này',
      noAutoProdNotice: 'Mọi mô hình mới đều ở trạng thái Experimental/Candidate và cần phê duyệt thủ công trước khi tích hợp vào FrameLens.',
      exportManifest: 'Xuất Manifest JSON',
      exportIntegration: 'Hướng dẫn tích hợp Codex',
      onnxParity: 'Kiểm định sai lệch ONNX',
      emptyTitle: 'Chưa có phiên bản mô hình nào',
      emptyBody:
        'Hoàn tất một phiên huấn luyện trên Local Worker hoặc nhập file model_manifest.json đã xuất để đăng ký phiên bản mô hình vào kho.',
      version: 'Phiên bản',
      datasetVersion: 'Dataset Version',
      size: 'Dung lượng',
      license: 'Giấy phép',
      status: 'Trạng thái triển khai',
      dependencies: 'Dependencies',
    },
    settings: {
      title: 'Cài đặt & Local Training Worker',
      subtitle: 'Cấu hình kết nối Worker cục bộ, bảo mật, gói mã nguồn Python cho Windows và sao lưu IndexedDB.',
      languageLabel: 'Ngôn ngữ giao diện',
      workerSection: 'Kết nối Local Training Worker',
      workerUrlLabel: 'Địa chỉ Worker (chỉ localhost)',
      workerTokenLabel: 'Worker Bearer Token (chỉ lưu trong bộ nhớ phiên)',
      workerTokenHint: 'Sao chép token hiển thị khi chạy start-worker.bat. Token không được lưu vào localStorage.',
      securitySection: 'Nguyên tắc Bảo mật & Quyền riêng tư',
      hardwareProfile: 'Hồ sơ tối ưu phần cứng mục tiêu',
      workerFilesSection: 'Mã nguồn Local Training Worker (Python / FastAPI / Windows)',
      storageSection: 'Dữ liệu cục bộ (IndexedDB)',
      exportFullBackup: 'Xuất toàn bộ Workspace (.zip)',
      importFullBackup: 'Nhập gói Workspace / Dataset (.json / .zip)',
      clearAllData: 'Xóa toàn bộ dữ liệu cục bộ',
      clearConfirmText: 'Xác nhận xóa vĩnh viễn toàn bộ dữ liệu IndexedDB trên trình duyệt này?',
    },
  },
  en: {
    appName: 'FrameLens Training Lab',
    appSubtitle: 'Short-Form Video Intelligence Research 1.0',
    nav: {
      overview: 'Research Overview',
      dataset: 'Dataset Manager',
      annotation: 'Annotation Studio',
      training: 'Training Center',
      evaluation: 'Evaluation Lab',
      registry: 'Model Registry',
      failures: 'Failure Analysis',
      settings: 'Settings & Worker',
    },
    worker: {
      offlineLabel: 'Offline · Worker Disconnected',
      onlineLabel: 'Online · Local Worker Connected',
      checkingLabel: 'Checking Worker...',
      disconnectedBannerTitle: 'Offline · Worker Disconnected',
      disconnectedBannerBody:
        'Local Training Worker is not connected (default 127.0.0.1:8765). You can still curate datasets, annotate frame-by-frame, and import/export JSON, CSV, or ZIP locally. Training is never simulated.',
      testConnection: 'Test Connection',
      downloadBundle: 'Download Local Worker (.zip)',
      localhostOnlyNote: 'Worker binds exclusively to localhost (127.0.0.1) and never exposes public ports.',
    },
    common: {
      searchPlaceholder: 'Search by ID, filename, source, or notes...',
      all: 'All',
      cancel: 'Cancel',
      save: 'Save Changes',
      delete: 'Delete',
      export: 'Export',
      import: 'Import',
      close: 'Close',
      notes: 'Notes',
      createdAt: 'Created',
      updatedAt: 'Updated',
      notVerified: 'NOT VERIFIED',
      verified: 'Verified',
      noData: 'No data yet',
      actions: 'Actions',
      openInStudio: 'Open at Timecode',
      resetFilters: 'Reset Filters',
      confirm: 'Confirm',
      copy: 'Copy',
      copied: 'Copied',
    },
    categories: {
      ugc_product_ads: 'UGC Product Ads',
      talking_head: 'Talking Head',
      cinematic: 'Cinematic',
      affiliate: 'Affiliate',
      educational: 'Educational',
      lifestyle: 'Lifestyle',
      product_demo: 'Product Demonstration',
      motion_graphics: 'Motion Graphics',
      ai_generated: 'AI-generated Video',
      mixed_media: 'Mixed Media',
    },
    annotationStatuses: {
      unlabeled: 'Unlabeled',
      in_progress: 'In Progress',
      labeled: 'Labeled',
      verified: 'Verified',
    },
    splits: {
      train: 'Train',
      val: 'Validation',
      test: 'Test',
      unassigned: 'Unassigned',
    },
    markerTypes: {
      hard_cut: 'Hard cut',
      fade: 'Fade',
      dissolve: 'Dissolve',
      transition: 'Transition',
      camera_movement: 'Camera movement',
      object_movement: 'Object movement',
      text_overlay: 'Text overlay',
      subtitle: 'Subtitle',
      audio_event: 'Audio event',
    },
    segmentLabels: {
      hook: 'Hook',
      introduction: 'Introduction',
      product_demo: 'Product demonstration',
      problem: 'Problem',
      solution: 'Solution',
      benefit: 'Benefit',
      body: 'Body',
      cta: 'CTA',
      outro: 'Outro',
      unknown: 'Unknown',
      uncertain: 'Uncertain',
    },
    hookTechniques: {
      text_first: 'Text-first hook',
      motion_first: 'Motion-first hook',
      product_first: 'Product-first hook',
      question: 'Question hook',
      problem: 'Problem hook',
      benefit_statement: 'Benefit statement',
      visual_demo: 'Visual demonstration',
      unknown: 'Unknown',
    },
    motionClasses: {
      static: 'Static shot',
      pan: 'Pan',
      tilt: 'Tilt',
      zoom: 'Zoom',
      tracking: 'Tracking',
      handheld: 'Handheld',
      object_movement: 'Object movement',
      camera_shake: 'Camera shake',
      transition: 'Transition',
      unknown: 'Unknown',
    },
    jobStatuses: {
      queued: 'Queued',
      preparing_dataset: 'Preparing dataset',
      training: 'Training',
      validating: 'Validating',
      evaluating: 'Evaluating',
      completed: 'Completed',
      failed: 'Failed',
      cancelled: 'Cancelled',
    },
    failureCategories: {
      false_cut_camera_motion: 'False cut from camera movement',
      false_cut_lighting: 'False cut from lighting change',
      missed_cut: 'Missed cut',
      wrong_scene_class: 'Wrong scene classification',
      wrong_ocr: 'Incorrect OCR',
      wrong_transition: 'Wrong transition detection',
      wrong_hook_class: 'Wrong hook classification',
      timestamp_error: 'Timestamp error',
    },
    modelStatuses: {
      experimental: 'Experimental',
      candidate: 'Candidate',
      validated: 'Validated',
      approved: 'Approved',
      rejected: 'Rejected',
      archived: 'Archived',
    },
    overview: {
      title: 'Research Overview',
      subtitle: 'Live state derived strictly from local IndexedDB records and Local Training Worker telemetry.',
      totalVideos: 'Total Videos',
      labeledVideos: 'Labeled Videos',
      verifiedVideos: 'Verified Videos',
      registeredModels: 'Registered Models',
      currentEngine: 'Baseline Engine',
      trainingJobs: 'Training Jobs',
      latestBenchmark: 'Latest Benchmark',
      commonFailures: 'Recurring Failures',
      hardwareTelemetry: 'Local Worker Hardware Telemetry',
      hardwareUnavailable: 'CPU, GPU, and RAM metrics are unavailable while Local Worker is disconnected.',
      emptyTitle: 'Start Research with Your First Real Dataset',
      emptyBody:
        'No videos or benchmarks are loaded yet. Import real 5–90s vertical (9:16) short-form videos with valid rights, or import an existing Dataset/Benchmark JSON, CSV, or ZIP bundle.',
      importFirstVideo: 'Import First Video',
      importDatasetFile: 'Import JSON / CSV / ZIP',
      openWorkerSetup: 'Configure Local Worker',
      roadmapTitle: 'Scientific Execution Roadmap (P0 → P1 → P2)',
    },
    dataset: {
      title: 'Dataset Manager',
      subtitle: 'Import real videos, run SHA-256 duplicate checks, enforce leakage-free splits, and audit licensing.',
      importVideos: 'Import Videos (.mp4, .webm, .mov)',
      importBundle: 'Import JSON / CSV / ZIP',
      exportJson: 'Export JSON',
      exportCsv: 'Export CSV',
      exportZip: 'Export ZIP',
      duplicateWarning: 'Duplicate SHA-256 video content detected in dataset',
      leakageWarning: 'Data leakage detected: identical source group or hash exists across train and val/test splits',
      privacyNotice:
        'Only import footage with clear usage rights. Never scrape TikTok/YouTube without permission or train on private customer videos.',
      emptyTitle: 'No Videos in Dataset',
      emptyBody:
        'Import local video files (stored strictly in browser IndexedDB, never uploaded externally) or import a JSON/CSV/ZIP archive.',
      editMetadata: 'Edit Metadata',
      videoId: 'Video ID',
      resolution: 'Resolution',
      duration: 'Duration',
      fps: 'FPS',
      category: 'Category',
      status: 'Annotation Status',
      source: 'Source',
      license: 'License',
      split: 'Dataset Split',
      sourceGroup: 'Source Group ID (Anti-Leakage)',
      annotateAction: 'Annotate',
      noLocalVideo: 'Metadata only (no local video binary attached)',
    },
    annotation: {
      title: 'Annotation Studio',
      selectVideoPrompt: 'Select a video from the Dataset to annotate',
      selectVideoBody:
        'Label frame-accurate cuts, transitions, motion, and narrative segments while comparing against rea-video baseline predictions.',
      goToDataset: 'Open Dataset Manager',
      addMarker: 'Add Marker',
      addSegment: 'Add Segment',
      splitShot: 'Split Shot at Playhead',
      mergeShots: 'Merge with Next Shot',
      prevFrame: 'Prev Frame',
      nextFrame: 'Next Frame',
      undo: 'Undo',
      redo: 'Redo',
      autosaved: 'Autosaved to IndexedDB',
      saving: 'Saving...',
      markVerified: 'Verify Ground Truth',
      verifiedBadge: 'Human Ground Truth Verified',
      humanLabel: 'Human Confirmed',
      predictedLabel: 'Algorithm Predicted',
      baselineTrack: 'Baseline (rea-video)',
      modelTrack: 'Model Prediction',
      humanTrack: 'Human Event Markers',
      segmentsTrack: 'Content Segments',
      inspectorTitle: 'Inspector',
      shortcutsTitle: 'Shortcuts',
      exportAnnotations: 'Export Annotations',
      uncertainFlag: 'Mark Uncertain',
      noVideoBlobNotice:
        'This video entry was imported from JSON/CSV metadata without a local media binary. You can still scrub the timeline or attach the original local file.',
      reattachVideo: 'Attach Local Video File',
      zoomTimeline: 'Timeline Zoom',
    },
    training: {
      title: 'Training Center',
      subtitle: 'Orchestrate real ML training runs on the Local Training Worker (Windows: i5-12400F / RTX 3050 6GB / 16GB RAM).',
      newJobTitle: 'Configure New Training Job',
      startJob: 'Dispatch Job to Local Worker',
      cancelJob: 'Cancel Job',
      workerRequiredError:
        'Cannot launch training while Local Training Worker is Offline. Start start-worker.bat on your Windows machine and reconnect.',
      noFakeTrainingNotice:
        'Training is never simulated with frontend timers. All job statuses, loss curves, and logs stream directly from the FastAPI Local Worker.',
      targetTask: 'Target Task',
      architecture: 'Model Architecture',
      datasetVersion: 'Dataset Version',
      features: 'Visual Features (OpenCV / NumPy)',
      randomSeed: 'Random Seed',
      device: 'Compute Device',
      outputDir: 'Output Subdirectory (Worker Workspace)',
      batchSize: 'Batch Size',
      epochs: 'Epochs',
      learningRate: 'Learning Rate',
      toleranceMs: 'Boundary Tolerance (ms)',
      thresholdTuning: 'Enable Validation Threshold Tuning',
      jobsListTitle: 'Training Jobs',
      noJobsTitle: 'No Training Jobs Recorded',
      noJobsBody: 'Connect your Local Training Worker to run feature extraction and train Model 01 — FrameLens CutNet.',
      p2GateNotice:
        'P2 Research Gate: Training remains locked until sufficient human-verified labeled segments exist in the dataset (minimum 20).',
      cutNetPriority: 'P1 Priority — Model 01: FrameLens CutNet (Lightweight CPU-first ML)',
      liveLogs: 'Worker Logs',
    },
    evaluation: {
      title: 'Evaluation Lab',
      subtitle: 'Measure Precision, Recall, F1, timestamp error, and compare rea-video baseline against new models.',
      importPredictionJson: 'Import Predictions (JSON)',
      runBaselineWorker: 'Run rea-video Baseline (Worker)',
      exportReportJson: 'Export Report JSON',
      exportReportCsv: 'Export Report CSV',
      toleranceLabel: 'Timestamp Tolerance (±ms)',
      baselineSelect: 'Baseline Engine',
      candidateSelect: 'Candidate Model',
      precision: 'Precision',
      recall: 'Recall',
      f1Score: 'F1 Score',
      falsePositives: 'False Positives',
      falseNegatives: 'False Negatives',
      timestampError: 'Timestamp Error (Mean / P95)',
      inferenceTime: 'Inference Time',
      ramUsage: 'RAM Usage',
      modelSize: 'Model Size',
      confusionMatrix: 'Confusion Matrix (Segment / Classification)',
      errorExplorer: 'Prediction Errors (FP / FN)',
      groundTruth: 'Ground Truth',
      baselinePred: 'Baseline Prediction (rea-video)',
      candidatePred: 'Candidate Model Prediction',
      leakageAuditTitle: 'Train / Validation / Test Leakage Audit',
      leakageClean: 'No source-group or SHA-256 leakage detected across splits.',
      emptyTitle: 'No Benchmark Runs Loaded',
      emptyBody:
        'Run the rea-video baseline via Local Worker or import a benchmark prediction JSON to compute exact Precision, Recall, F1, and inspect error timecodes.',
      logAsFailure: 'Log to Failure Analysis',
    },
    failures: {
      title: 'Failure Analysis',
      subtitle: 'Catalog algorithmic failure modes with video evidence and timecode. Ground truth is never auto-overwritten.',
      addFailure: 'Log Failure Case',
      queuedCount: 'Queued for next dataset / evaluation cycle',
      queueForNextDataset: 'Queue for next dataset version',
      queuedLabel: 'Queued for next cycle',
      groundTruthImmutable: 'Safety invariant: Model predictions never automatically overwrite human-verified ground truth.',
      emptyTitle: 'No Failure Cases Logged',
      emptyBody:
        'Promote False Positives or False Negatives from Evaluation Lab or log an observed failure case manually.',
      predicted: 'Predicted',
      groundTruth: 'Ground Truth',
      timecode: 'Timecode',
      evidence: 'Video Evidence',
    },
    registry: {
      title: 'Model Registry',
      subtitle: 'Track versions, manifests, ONNX numerical parity, comparisons, and safe rollbacks. Never auto-deployed to production.',
      importManifest: 'Register / Import Manifest (JSON)',
      compareVersions: 'Compare Versions',
      rollback: 'Rollback to Version',
      noAutoProdNotice: 'New models always enter as Experimental or Candidate and require explicit human approval before FrameLens production use.',
      exportManifest: 'Export Manifest JSON',
      exportIntegration: 'Codex Integration Guide',
      onnxParity: 'ONNX Parity Verification',
      emptyTitle: 'No Registered Models',
      emptyBody:
        'Complete a real CutNet run on the Local Worker or import an exported model_manifest.json to track versions here.',
      version: 'Version',
      datasetVersion: 'Dataset Version',
      size: 'Size',
      license: 'License',
      status: 'Deployment Status',
      dependencies: 'Dependencies',
    },
    settings: {
      title: 'Settings & Local Training Worker',
      subtitle: 'Configure localhost worker connection, security guardrails, Windows Python source bundle, and IndexedDB backups.',
      languageLabel: 'Interface Language',
      workerSection: 'Local Training Worker Connection',
      workerUrlLabel: 'Worker Base URL (localhost only)',
      workerTokenLabel: 'Worker Bearer Token (kept in session memory only)',
      workerTokenHint: 'Paste the token printed by start-worker.bat. Tokens are never persisted to localStorage.',
      securitySection: 'Security & Privacy Guardrails',
      hardwareProfile: 'Target Local Hardware Profile',
      workerFilesSection: 'Local Training Worker Source Code (Python / FastAPI / Windows)',
      storageSection: 'Local Browser Storage (IndexedDB)',
      exportFullBackup: 'Export Full Workspace (.zip)',
      importFullBackup: 'Import Workspace / Dataset (.json / .zip)',
      clearAllData: 'Clear All Local Data',
      clearConfirmText: 'Permanently delete all IndexedDB records in this browser?',
    },
  },
};
