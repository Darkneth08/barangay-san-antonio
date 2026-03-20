export const mockBootstrap = {
  announcements: [
    {
      id: 'ann-1',
      title: 'Barangay Assembly Schedule',
      content: 'Community assembly this Saturday at the barangay hall.',
      category: 'event',
      date: new Date().toISOString(),
      imageUrl: '',
      likes: 12,
      views: 45,
      important: true
    },
    {
      id: 'ann-2',
      title: 'Health Advisory',
      content: 'Maintain cleanliness and proper waste segregation this week.',
      category: 'notice',
      date: new Date().toISOString(),
      imageUrl: '',
      likes: 7,
      views: 28,
      important: false
    }
  ],
  services: [
    {
      id: 'svc-1',
      name: 'Barangay Clearance',
      description: 'Request a barangay clearance for employment or general transactions.',
      requirements: 'Valid ID, proof of residency',
      category: 'Documents',
      fee: 'PHP 50.00',
      duration: 'Same day',
      officeLocation: 'Barangay Hall Main Office',
      whoCanApply: 'Residents',
      formUrl: '',
      trackingInfo: 'Visit the barangay office for follow-up.',
      isActive: true
    }
  ],
  officials: [
    {
      id: 'off-1',
      name: 'Barangay Captain',
      position: 'Punong Barangay',
      photoUrl: '',
      order: 1
    }
  ],
  bookingCatalog: {
    vehicles: [],
    gyms: []
  },
  contact: {
    address: 'Barangay Hall, San Antonio, Davao City',
    phonePrimary: '(082) 221 9563',
    phoneSecondary: '+63 917 123 4567',
    emailPrimary: 'info@barangaysanantonio.gov.ph',
    emailSecondary: 'support@barangaysanantonio.gov.ph',
    officeHoursWeekday: 'Monday - Friday: 8:00 AM - 5:00 PM',
    officeHoursWeekend: 'Saturday: 8:00 AM - 12:00 PM',
    mapEmbedUrl: ''
  }
};

export const mockNotifications = [
  {
    id: 'notif-1',
    title: 'New announcement available',
    body: 'Barangay Assembly Schedule was posted.',
    timestamp: 'Today'
  },
  {
    id: 'notif-2',
    title: 'Office hours reminder',
    body: 'Barangay office opens at 8:00 AM on weekdays.',
    timestamp: 'Yesterday'
  }
];
