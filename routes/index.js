const express = require('express');
const router = express.Router();
const Announcement = require('../models/Announcement');
const Official = require('../models/Official');
const Service = require('../models/Service');
const Contact = require('../models/Contact');
const SystemSetting = require('../models/SystemSetting');

const DEFAULT_WEBSITE_CONTENT = {
  establishedYear: 1950,
  aboutHistory: 'Barangay San Antonio was officially established in 1950 and named in honor of Saint Anthony of Padua. From a humble community, it has grown into a vibrant barangay focused on transparent governance and quality public service.',
  aboutMission: 'To deliver efficient and transparent public service, promote sustainable development, and foster a peaceful and progressive community through active citizen participation.',
  aboutVision: 'A model barangay known for good governance, community solidarity, and sustainable development, where every resident enjoys a better quality of life.',
  contactAddress: '3JRH+HC4, Davao City, Davao del Sur, Philippines',
  contactPhonePrimary: '(082) 221 9563',
  contactPhoneSecondary: '+63 917 123 4567',
  contactEmailPrimary: 'info@barangaysanantonio.gov.ph',
  contactEmailSecondary: 'support@barangaysanantonio.gov.ph',
  officeHoursWeekday: 'Monday - Friday: 8:00 AM - 5:00 PM',
  officeHoursWeekend: 'Saturday: 8:00 AM - 12:00 PM',
  mapEmbedUrl: 'https://maps.google.com/maps?q=7.0913968,125.6285826&z=17&output=embed'
};

const DEFAULT_HOME_CONTENT = {
  heroTitle: 'Welcome to Barangay San Antonio',
  heroSubtitle: 'Your trusted partner in community development and service since 1950',
  heroPrimaryLabel: 'Learn More',
  heroPrimaryUrl: '/about',
  heroSecondaryLabel: 'Our Services',
  heroSecondaryUrl: '/services',
  heroImageUrl: 'https://scontent.fdvo2-2.fna.fbcdn.net/v/t39.30808-6/502622138_29901237902855844_5593200864547944578_n.jpg?stp=cp6_dst-jpg_tt6&_nc_cat=107&ccb=1-7&_nc_sid=2a1932&_nc_eui2=AeGfNapwj8SZmPzXnGQU__mxTPT2yxxs9AlM9PbLHGz0CS8V0ZYCavxXN_tUOIls0Ztu-WmU4m27BigdafgnJtqs&_nc_ohc=EOmEH_4YN-0Q7kNvwHhstLn&_nc_oc=AdnfOpCQdHsQTN7tbT7xoR3_kLggjw-IWA7B404GHQqfcALb8CMHClRbzjskefwWlYw&_nc_zt=23&_nc_ht=scontent.fdvo2-2.fna&_nc_gid=79rjUxP0hd-UBhPuGxwmZA&oh=00_Aft6r8AAsyELWc7iKhOprwJXAvINYps5yetdF4Nzvxca8A&oe=69A2544F',
  featuresTitle: 'Why Choose Barangay San Antonio?',
  featuresSubtitle: 'We are committed to serving you better every day',
  feature1Title: 'Fast Service',
  feature1Description: 'Quick processing of documents and requests with minimal waiting time.',
  feature2Title: 'Community Focused',
  feature2Description: 'Programs and projects that benefit every resident of our barangay.',
  feature3Title: 'Peace & Order',
  feature3Description: "24/7 security and peacekeeping to ensure everyone's safety.",
  feature4Title: 'Health Services',
  feature4Description: 'Regular medical missions and health programs for all ages.',
  newsTitle: 'Latest Announcements',
  newsSubtitle: "Stay updated with what's happening in our barangay",
  newsButtonLabel: 'View All Announcements',
  ctaTitle: 'Need Assistance?',
  ctaSubtitle: 'Visit us at the Barangay Hall or send us a message online',
  ctaPrimaryLabel: 'Contact Us',
  ctaPrimaryUrl: '/contact',
  ctaSecondaryLabel: 'Our Services',
  ctaSecondaryUrl: '/services'
};

const normalizeMapEmbedUrl = (url) => {
  const fallback = DEFAULT_WEBSITE_CONTENT.mapEmbedUrl;
  const raw = String(url || '').trim();
  if (!raw) return fallback;
  if (raw.includes('output=embed')) return raw;
  const atMatch = raw.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (atMatch) return `https://maps.google.com/maps?q=${atMatch[1]},${atMatch[2]}&z=17&output=embed`;
  const queryMatch = raw.match(/[?&]q=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (queryMatch) return `https://maps.google.com/maps?q=${queryMatch[1]},${queryMatch[2]}&z=17&output=embed`;
  return raw;
};

const getWebsiteContent = async () => {
  const setting = await SystemSetting.findOne({ key: 'website_content' }).lean();
  const value = (setting && setting.value && typeof setting.value === 'object') ? setting.value : {};
  const merged = { ...DEFAULT_WEBSITE_CONTENT, ...value };
  return {
    ...merged,
    mapEmbedUrl: normalizeMapEmbedUrl(merged.mapEmbedUrl)
  };
};

const getHomeContent = async () => {
  const setting = await SystemSetting.findOne({ key: 'home_page_content' }).lean();
  const value = (setting && setting.value && typeof setting.value === 'object') ? setting.value : {};
  return { ...DEFAULT_HOME_CONTENT, ...value };
};

// Home page
router.get('/', async (req, res) => {
  try {
    const [announcements, officials, services, homeContent] = await Promise.all([
      Announcement.find().sort({ date: -1 }).limit(3),
      Official.find().sort({ order: 1 }).limit(4),
      Service.find().limit(4),
      getHomeContent()
    ]);
    
    res.render('index', { 
      announcements,
      officials,
      services,
      homeContent,
      title: 'Barangay San Antonio - Home',
      currentPage: 'home',
      user: req.session.user || null,
      messages: {
        success: req.query.success,
        error: req.query.error
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { 
      message: 'Server Error',
      user: req.session.user || null 
    });
  }
});

// About page
router.get('/about', async (req, res) => {
  try {
    const [officials, totalOfficials, websiteContent] = await Promise.all([
      Official.find().sort({ order: 1 }),
      Official.countDocuments(),
      getWebsiteContent()
    ]);
    
    res.render('about', { 
      officials,
      totalOfficials,
      websiteContent,
      title: 'About Us - Barangay San Antonio',
      currentPage: 'about',
      user: req.session.user || null,
      messages: {
        success: req.query.success,
        error: req.query.error
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { 
      message: 'Server Error',
      user: req.session.user || null 
    });
  }
});

// News page with pagination
router.get('/news', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = 6;
    const skip = (page - 1) * limit;
    
    const total = await Announcement.countDocuments();
    const announcements = await Announcement.find()
      .sort({ date: -1 })
      .skip(skip)
      .limit(limit) || [];
    
    const totalPages = Math.ceil(total / limit);
    
    res.render('news', { 
      announcements,
      currentPage: page,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
      nextPage: page + 1,
      prevPage: page - 1,
      title: 'News & Announcements - Barangay San Antonio',
      pageTitle: 'news',
      user: req.session.user || null,
      messages: {
        success: req.query.success,
        error: req.query.error
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { 
      message: 'Server Error',
      user: req.session.user || null 
    });
  }
});

// Single news article
router.get('/news/:id', async (req, res) => {
  try {
    const announcement = await Announcement.findById(req.params.id);
    if (!announcement) {
      return res.status(404).render('404', { 
        title: 'Page Not Found',
        user: req.session.user || null 
      });
    }
    
    // Get related announcements
    const relatedAnnouncements = await Announcement.find({
      _id: { $ne: announcement._id },
      category: announcement.category
    })
    .sort({ date: -1 })
    .limit(3);
    
    res.render('news-single', { 
      announcement,
      relatedAnnouncements,
      title: announcement.title,
      currentPage: 'news',
      user: req.session.user || null,
      messages: {
        success: req.query.success,
        error: req.query.error
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { 
      message: 'Server Error',
      user: req.session.user || null 
    });
  }
});

// Services page
router.get('/services', async (req, res) => {
  try {
    const services = await Service.find() || [];
    const categories = [...new Set(services.map(s => s.category))];
    
    res.render('services', { 
      services,
      categories,
      title: 'Services - Barangay San Antonio',
      currentPage: 'services',
      user: req.session.user || null,
      messages: {
        success: req.query.success,
        error: req.query.error
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { 
      message: 'Server Error',
      user: req.session.user || null 
    });
  }
});

// Service details page
router.get('/services/:id', async (req, res) => {
  try {
    const service = await Service.findById(req.params.id);
    if (!service) {
      return res.status(404).render('404', { 
        title: 'Service Not Found',
        user: req.session.user || null 
      });
    }
    
    res.render('service-detail', { 
      service,
      title: service.name + ' - Barangay San Antonio',
      currentPage: 'services',
      user: req.session.user || null,
      messages: {
        success: req.query.success,
        error: req.query.error
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { 
      message: 'Server Error',
      user: req.session.user || null 
    });
  }
});

// Contact page
router.get('/contact', (req, res) => {
  getWebsiteContent()
    .then((websiteContent) => {
      res.render('contact', { 
        success: req.query.success === 'true' || false,
        error: req.query.error || null,
        formData: {},
        websiteContent,
        title: 'Contact Us - Barangay San Antonio',
        currentPage: 'contact',
        user: req.session.user || null,
        messages: {
          success: req.query.success,
          error: req.query.error
        }
      });
    })
    .catch((err) => {
      console.error(err);
      res.status(500).render('error', {
        message: 'Server Error',
        user: req.session.user || null
      });
    });
});

// Contact form submission
router.post('/contact', async (req, res) => {
  try {
    const { name, email, message } = req.body;
    const websiteContent = await getWebsiteContent();
    
    // Basic validation
    if (!name || !email || !message) {
      return res.render('contact', { 
        success: false,
        error: 'All fields are required',
        formData: { name, email, message },
        websiteContent,
        title: 'Contact Us - Barangay San Antonio',
        currentPage: 'contact',
        user: req.session.user || null
      });
    }

    // Email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.render('contact', { 
        success: false,
        error: 'Please enter a valid email address',
        formData: { name, email, message },
        websiteContent,
        title: 'Contact Us - Barangay San Antonio',
        currentPage: 'contact',
        user: req.session.user || null
      });
    }

    const newContact = new Contact({ 
      name, 
      email, 
      message,
      date: new Date(),
      isRead: false
    });
    
    await newContact.save();
    
    // Redirect with success message
    res.redirect('/contact?success=true&message=Your message has been sent successfully!');
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { 
      message: 'Server Error',
      user: req.session.user || null 
    });
  }
});

// Search functionality
router.get('/search', async (req, res) => {
  try {
    const query = req.query.q;
    if (!query) {
      return res.redirect('/');
    }
    
    const announcements = await Announcement.find({
      $or: [
        { title: { $regex: query, $options: 'i' } },
        { content: { $regex: query, $options: 'i' } }
      ]
    }).sort({ date: -1 }).limit(10);
    
    const services = await Service.find({
      $or: [
        { name: { $regex: query, $options: 'i' } },
        { description: { $regex: query, $options: 'i' } }
      ]
    }).limit(10);
    
    res.render('search-results', {
      query,
      announcements,
      services,
      title: 'Search Results - Barangay San Antonio',
      currentPage: 'search',
      user: req.session.user || null,
      messages: {
        success: req.query.success,
        error: req.query.error
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { 
      message: 'Server Error',
      user: req.session.user || null 
    });
  }
});

// Sitemap
router.get('/sitemap', (req, res) => {
  res.render('sitemap', {
    title: 'Sitemap - Barangay San Antonio',
    currentPage: 'sitemap',
    user: req.session.user || null
  });
});

// Privacy Policy
router.get('/privacy', (req, res) => {
  res.render('privacy', {
    title: 'Privacy Policy - Barangay San Antonio',
    currentPage: 'privacy',
    user: req.session.user || null
  });
});

// Terms of Service
router.get('/terms', (req, res) => {
  res.render('terms', {
    title: 'Terms of Service - Barangay San Antonio',
    currentPage: 'terms',
    user: req.session.user || null
  });
});

module.exports = router;
