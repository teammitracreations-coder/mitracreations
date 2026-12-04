document.addEventListener('DOMContentLoaded', function() {
  if (typeof OrderManager !== 'undefined') {
    OrderManager.init();
  }

  document.querySelectorAll('.modal-overlay').forEach(function(modal) {
    modal.addEventListener('click', function(event) {
      if (event.target === modal || event.target.closest('.modal-close-btn')) {
        modal.classList.remove('active');
      }
    });
  });

  const privacyLink = document.getElementById('open-privacy-policy');
  const privacyModal = document.getElementById('privacy-policy-modal');
  if (privacyLink && privacyModal) {
    privacyLink.addEventListener('click', function(event) {
      event.preventDefault();
      privacyModal.classList.add('active');
    });
  }
});
